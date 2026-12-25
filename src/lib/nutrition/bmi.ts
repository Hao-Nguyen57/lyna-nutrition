import {
  VDD_3777_BMI_SD_CUTOFFS_BOYS,
  VDD_3777_BMI_SD_CUTOFFS_GIRLS,
  VDD_3777_BMI_TABLE_MAX_MONTH,
  VDD_3777_BMI_TABLE_MIN_MONTH,
  WHO_BMI_FOR_AGE_MAX_MONTH,
  WHO_BMI_FOR_AGE_MIN_MONTH,
  WHO_BMI_FOR_AGE_WHO2006_MAX_MONTH,
  WHO_BMI_LMS_BOYS,
  WHO_BMI_LMS_GIRLS,
  WhoBmiLmsTuple,
} from '../../data/whoBmiForAgeReference';
import {
  BmiReferenceSource,
  BmiResult,
  PediatricBmiCategory,
  PediatricBmiEvaluation,
  PediatricBmiSdCutoffs,
} from '../../types/nutrition';
import { BiologicalSex } from '../../types/user';

const PEDIATRIC_BMI_UPPER_AGE_YEARS = 19; // < 19 years (24–227 completed months) uses BMI-for-age; >= 19 uses adult BMI

const URL_QD_3777_BYT =
  'https://viendinhduong.vn/storage/app/uploads/public/2026/09/11/y2026_1216_q_3777_byt_ban_hanh_tai_lieu_huong_dan_chuyen_mon.pdf';
const URL_WHO_2006 =
  'https://www.who.int/tools/child-growth-standards/standards/body-mass-index-for-age-bmi-for-age';
const URL_WHO_2007 =
  'https://www.who.int/tools/growth-reference-data-for-5to19-years/indicators/bmi-for-age';

export const ALL_BMI_Z_THRESHOLDS = [-3, -2, -1, 0, 1, 2, 3] as const;
const Z_BOUNDARY_EPS = 1e-9;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function roundSymmetric(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  const rounded = (Math.sign(value) * Math.round(Math.abs(value) * factor)) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function formatViDecimal(n: number, decimals = 1): string {
  return n.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatSignedFixedVi(value: number, decimals: number): string {
  const normalized = Object.is(value, -0) || Math.abs(value) === 0 ? 0 : value;
  const absFormatted = formatViDecimal(Math.abs(normalized), decimals);
  if (normalized > 0) return `+${absFormatted} SD`;
  if (normalized < 0) return `−${absFormatted} SD`;
  return `${absFormatted} SD`;
}

function formatThresholdIntegerLabel(t: number): string {
  if (t > 0) return `+${t} SD`;
  if (t < 0) return `−${Math.abs(t)} SD`;
  return '0 SD';
}

/**
 * Smart threshold-aware Z-score formatter:
 * - Defaults to 2 decimal places (Vietnamese decimal comma, Unicode minus `−`, never `−0,00 SD`).
 * - Exact threshold hits (within 1e-9) display cleanly as 2 decimals (e.g. `+2,00 SD`, `0,00 SD`).
 * - Near-threshold values whose 2-decimal rounding would collapse onto a threshold or cross into
 *   another classification / Z-score band automatically escalate to 3 or 4 decimal places.
 * - If still indistinguishable at 4 decimal places (within < 0.00005 of a threshold without equaling it),
 *   displays a strict inequality relative to that threshold (e.g. `> +2 SD`, `< −3 SD`).
 */
export function formatZScoreDisplay(
  z: number,
  options?: { ageMonths?: number; thresholds?: readonly number[] }
): string {
  if (!Number.isFinite(z)) return '—';
  const thresholds = options?.thresholds ?? ALL_BMI_Z_THRESHOLDS;
  const ageMonths = options?.ageMonths;

  // 1. Exact threshold hit
  for (const t of thresholds) {
    if (Math.abs(z - t) <= Z_BOUNDARY_EPS) {
      return formatSignedFixedVi(t, 2);
    }
  }

  const rawCategory =
    ageMonths !== undefined ? classifyPediatricBmi(z, ageMonths).category : null;
  const rawBand = describeZScoreBand(z);

  // 2. Try 2, 3, then 4 decimal places while strictly preserving threshold side, band & category
  for (const decimals of [2, 3, 4] as const) {
    const candidate = roundSymmetric(z, decimals);
    let consistent = true;
    for (const t of thresholds) {
      if (z > t + Z_BOUNDARY_EPS && !(candidate > t)) {
        consistent = false;
        break;
      }
      if (z < t - Z_BOUNDARY_EPS && !(candidate < t)) {
        consistent = false;
        break;
      }
    }
    if (consistent && rawCategory !== null) {
      if (classifyPediatricBmi(candidate, ageMonths!).category !== rawCategory) {
        consistent = false;
      }
    }
    if (consistent && describeZScoreBand(candidate) !== rawBand) {
      consistent = false;
    }
    if (consistent) {
      return formatSignedFixedVi(candidate, decimals);
    }
  }

  // 3. Extremely close to a threshold (e.g. +2.000001 or -3.000001): strict inequality
  let nearestThreshold = thresholds[0];
  let minDist = Math.abs(z - nearestThreshold);
  for (let i = 1; i < thresholds.length; i++) {
    const dist = Math.abs(z - thresholds[i]);
    if (dist < minDist) {
      minDist = dist;
      nearestThreshold = thresholds[i];
    }
  }
  const operator = z > nearestThreshold ? '>' : '<';
  return `${operator} ${formatThresholdIntegerLabel(nearestThreshold)}`;
}

export interface BmiValueResult {
  rawValue: number;
  roundedValue: number;
  heightM: number;
}

/**
 * Pure BMI formula: weight (kg) / height (m)^2.
 * Returns both exact unrounded `rawValue` (for classification) and `roundedValue` (1 decimal for display).
 */
export function calculateBmiValue(weightKg: number, heightCm: number): BmiValueResult {
  if (
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    weightKg <= 0 ||
    heightCm <= 0
  ) {
    throw new Error('Chiều cao và cân nặng phải lớn hơn 0 để tính BMI.');
  }

  const heightM = heightCm / 100;
  const rawValue = weightKg / (heightM * heightM);
  return {
    rawValue,
    roundedValue: round1(rawValue),
    heightM,
  };
}

/**
 * Computes exact completed age in months from a calendar birth date (`YYYY-MM-DD`) and reference date.
 * Returns null if birthDate is missing, malformed, non-existent on calendar, or in the future.
 */
export function calculateCompletedMonthsFromBirthDate(
  birthDate: string | null | undefined,
  referenceDate: Date = new Date()
): number | null {
  if (!birthDate || typeof birthDate !== 'string') return null;
  const trimmed = birthDate.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  // Validate real calendar date (e.g. reject 2020-02-31)
  const checkDate = new Date(year, month - 1, day);
  if (
    checkDate.getFullYear() !== year ||
    checkDate.getMonth() !== month - 1 ||
    checkDate.getDate() !== day
  ) {
    return null;
  }

  const refYear = referenceDate.getFullYear();
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();

  let totalMonths = (refYear - year) * 12 + (refMonth - month);
  if (refDay < day) {
    totalMonths -= 1;
  }
  if (totalMonths < 0 || totalMonths > 120 * 12) return null;
  return totalMonths;
}

/**
 * Resolves exact completed age in months for pediatric BMI-for-age evaluation.
 * - Priority 1: valid `birthDate` (`YYYY-MM-DD`).
 * - Priority 2: explicit `age` (years) + `ageExtraMonths` (integer 0–11).
 * - NEVER fabricates months (`age * 12`) when the user has not supplied `ageExtraMonths` or `birthDate`.
 */
export function resolveAgeInMonths(params: {
  age: number;
  ageExtraMonths?: number | null;
  birthDate?: string | null;
  referenceDate?: Date;
}): number | null {
  const { age, ageExtraMonths, birthDate, referenceDate } = params;
  if (birthDate) {
    const fromDob = calculateCompletedMonthsFromBirthDate(birthDate, referenceDate);
    if (fromDob !== null) return fromDob;
  }
  if (!Number.isFinite(age) || age < 0) return null;
  if (
    ageExtraMonths !== null &&
    ageExtraMonths !== undefined &&
    Number.isInteger(ageExtraMonths) &&
    ageExtraMonths >= 0 &&
    ageExtraMonths <= 11
  ) {
    return Math.floor(age) * 12 + ageExtraMonths;
  }
  return null;
}

export interface ResolvedBmiReference {
  ageMonths: number;
  sex: BiologicalSex;
  dataset: 'who_2006' | 'who_2007';
  ageGroup: 'under_5' | '5_to_10' | '10_to_19';
  lms: WhoBmiLmsTuple;
  /** Verified display SD cutoffs (VDD QĐ 3777/QĐ-BYT Mục 7.6.1/7.6.2 for 61–191m; WHO 2006/2007 outside) */
  sdCutoffs: PediatricBmiSdCutoffs;
  /** Exact unrounded LMS-computed SD cutoffs (strictly separated from display values) */
  rawSdCutoffs: PediatricBmiSdCutoffs;
  sourceCitation: string;
  referenceSource: BmiReferenceSource;
  referenceId: string;
}

function bmiFromLms(L: number, M: number, S: number, z: number): number {
  return M * Math.pow(1 + L * S * z, 1 / L);
}

/**
 * Builds a concise single-line summary from structured `BmiReferenceSource`
 * so UI, Copy, and PDF share one single source of truth without hardcoded strings.
 */
export function formatBmiReferenceSourceSummary(src: BmiReferenceSource): string {
  return `Hướng dẫn đánh giá: ${src.assessmentGuideline} · Bảng tham chiếu: ${src.referenceTable} · Tham số tính Z-score: ${src.calculationDataset}`;
}

/**
 * Resolves the verified LMS tuple (for calculation), verified display SD cutoffs,
 * age group, and structured 3-layer source attribution for a given completed month (24–227)
 * and biological sex.
 *
 * Month-age boundaries strictly follow each document's verified coverage:
 * - 24–59 months (3–under 5y): WHO Child Growth Standards (2006) + Bộ Y tế QĐ 3777/QĐ-BYT guideline
 * - 60 months (exact 5y 0m): Bộ Y tế QĐ 3777/QĐ-BYT (Bảng 8–9 criteria) + WHO (2006) table & LMS
 *   (strictly does NOT cite Phụ lục 6 Mục 7.6.1/7.6.2, which start at 61 months)
 * - 61–191 months (5y 1m – under 16y): Bộ Y tế QĐ 3777/QĐ-BYT (Bảng 8–9 & Phụ lục 6 Mục 7.6.1/7.6.2
 *   verified 1,834/1,834 display cutoffs) + WHO Growth Reference (2007) LMS parameters
 * - 192–227 months (16y – under 19y): VDD community anthropometry guidance (10–under 19y)
 *   + WHO Growth Reference (2007) table & LMS parameters
 */
export function resolveBmiReference(
  ageMonths: number,
  sex: BiologicalSex
): ResolvedBmiReference | null {
  if (
    !Number.isInteger(ageMonths) ||
    ageMonths < WHO_BMI_FOR_AGE_MIN_MONTH ||
    ageMonths >= WHO_BMI_FOR_AGE_MAX_MONTH // 228 months = exact 19y 0m -> adult BMI
  ) {
    return null;
  }
  if (sex !== 'male' && sex !== 'female') return null;

  const table = sex === 'male' ? WHO_BMI_LMS_BOYS : WHO_BMI_LMS_GIRLS;
  const lms = table[ageMonths];
  if (!lms) return null;

  const [L, M, S] = lms;
  const rawSdCutoffs: PediatricBmiSdCutoffs = {
    sd3neg: bmiFromLms(L, M, S, -3),
    sd2neg: bmiFromLms(L, M, S, -2),
    sd1neg: bmiFromLms(L, M, S, -1),
    median: M,
    sd1: bmiFromLms(L, M, S, 1),
    sd2: bmiFromLms(L, M, S, 2),
    sd3: bmiFromLms(L, M, S, 3),
  };

  // Display SD cutoffs: use verified Bộ Y tế QĐ 3777/QĐ-BYT table directly for 61–191 months;
  // outside that verified range (24–60 WHO 2006 and 192–227 WHO 2007), use direct 1-decimal LMS values.
  let sdCutoffs: PediatricBmiSdCutoffs;
  if (
    ageMonths >= VDD_3777_BMI_TABLE_MIN_MONTH &&
    ageMonths <= VDD_3777_BMI_TABLE_MAX_MONTH
  ) {
    const vddTable =
      sex === 'male' ? VDD_3777_BMI_SD_CUTOFFS_BOYS : VDD_3777_BMI_SD_CUTOFFS_GIRLS;
    const verifiedTuple = vddTable[ageMonths];
    sdCutoffs = verifiedTuple
      ? {
          sd3neg: verifiedTuple[0],
          sd2neg: verifiedTuple[1],
          sd1neg: verifiedTuple[2],
          median: verifiedTuple[3],
          sd1: verifiedTuple[4],
          sd2: verifiedTuple[5],
          sd3: verifiedTuple[6],
        }
      : {
          sd3neg: round1(rawSdCutoffs.sd3neg),
          sd2neg: round1(rawSdCutoffs.sd2neg),
          sd1neg: round1(rawSdCutoffs.sd1neg),
          median: round1(rawSdCutoffs.median),
          sd1: round1(rawSdCutoffs.sd1),
          sd2: round1(rawSdCutoffs.sd2),
          sd3: round1(rawSdCutoffs.sd3),
        };
  } else {
    sdCutoffs = {
      sd3neg: round1(rawSdCutoffs.sd3neg),
      sd2neg: round1(rawSdCutoffs.sd2neg),
      sd1neg: round1(rawSdCutoffs.sd1neg),
      median: round1(rawSdCutoffs.median),
      sd1: round1(rawSdCutoffs.sd1),
      sd2: round1(rawSdCutoffs.sd2),
      sd3: round1(rawSdCutoffs.sd3),
    };
  }

  const dataset: 'who_2006' | 'who_2007' =
    ageMonths <= WHO_BMI_FOR_AGE_WHO2006_MAX_MONTH ? 'who_2006' : 'who_2007';

  let ageGroup: 'under_5' | '5_to_10' | '10_to_19';
  let referenceSource: BmiReferenceSource;
  let sourceCitation: string;

  if (ageMonths < 60) {
    // 24–59 months (3 to under 5 years in app): WHO 2006 Standards + Bộ Y tế QĐ 3777 under-5 guideline
    ageGroup = 'under_5';
    referenceSource = {
      assessmentGuideline:
        'Hướng dẫn đánh giá tình trạng dinh dưỡng trẻ dưới 5 tuổi (Bộ Y tế / Viện Dinh dưỡng VN · QĐ 3777/QĐ-BYT, 2024)',
      referenceTable:
        'WHO Child Growth Standards (2006) — Bảng BMI theo tháng tuổi (2–5 tuổi / 24–60 tháng)',
      calculationDataset: 'WHO Child Growth Standards (2006) — Bộ tham số LMS (24–60 tháng)',
      referenceId: 'who-bmi-for-age-2006',
      sourceUrl: URL_WHO_2006,
      minAgeMonths: 24,
      maxAgeMonths: 59,
    };
    sourceCitation =
      'WHO Child Growth Standards (2006) — Bảng BMI theo tuổi & tham số LMS (24–59 tháng) · Hướng dẫn đánh giá trẻ dưới 5 tuổi: Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024)';
  } else if (ageMonths === 60) {
    // Exact 5 years 0 months (60 months):
    // Bảng 8–9 QĐ 3777/QĐ-BYT governs >= 5y classification, while Phụ lục 6 Mục 7.6.1/7.6.2 starts at 61 months;
    // actual BMI table & LMS parameters at month 60 come directly from WHO Child Growth Standards (2006).
    ageGroup = '5_to_10';
    referenceSource = {
      assessmentGuideline:
        'Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Bảng 8 & Bảng 9, ngưỡng phân loại trẻ từ 5 tuổi)',
      referenceTable:
        'WHO Child Growth Standards (2006) — Bảng BMI theo tuổi (mốc 60 tháng; Phụ lục 6 QĐ 3777/QĐ-BYT bắt đầu từ 61 tháng)',
      calculationDataset: 'WHO Child Growth Standards (2006) — Bộ tham số LMS (mốc 60 tháng)',
      referenceId: 'who-bmi-for-age-2006',
      sourceUrl: URL_WHO_2006,
      tableSection: 'Bảng 8 & Bảng 9',
      minAgeMonths: 60,
      maxAgeMonths: 60,
    };
    sourceCitation =
      'Hướng dẫn đánh giá: Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Bảng 8 & Bảng 9) · Dữ liệu bảng BMI & tham số LMS (mốc 60 tháng): WHO Child Growth Standards (2006)';
  } else if (ageMonths <= VDD_3777_BMI_TABLE_MAX_MONTH) {
    // 61–191 months (5y 1m to under 16y): covered directly by Bộ Y tế QĐ 3777/QĐ-BYT Phụ lục 6 Mục 7.6.1/7.6.2
    ageGroup = ageMonths < 120 ? '5_to_10' : '10_to_19';
    const sectionRef = sex === 'male' ? 'Mục 7.6.2' : 'Mục 7.6.1';
    const sexTableDesc = sex === 'male' ? 'trẻ em trai' : 'trẻ em gái';
    referenceSource = {
      assessmentGuideline:
        'Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Bảng 8 & Bảng 9)',
      referenceTable: `Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Phụ lục 6, ${sectionRef}, ${sexTableDesc} 61–191 tháng)`,
      calculationDataset: 'WHO Growth Reference (2007) — Bộ tham số LMS (61–228 tháng)',
      referenceId: 'vn-moh-3777-2024',
      sourceUrl: URL_QD_3777_BYT,
      tableSection: `Phụ lục 6, ${sectionRef}`,
      minAgeMonths: VDD_3777_BMI_TABLE_MIN_MONTH,
      maxAgeMonths: VDD_3777_BMI_TABLE_MAX_MONTH,
    };
    sourceCitation = `Đối chiếu: Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Bảng 8, 9 & Phụ lục 6, ${sectionRef}) · Tham số LMS tính Z-score: WHO Growth Reference — WHO (2007)`;
  } else {
    // 192–227 months (16y to under 19y): VDD guidance covers 10 to under 19y; supplemented by WHO 2007 5–19y table
    ageGroup = '10_to_19';
    referenceSource = {
      assessmentGuideline:
        'Hướng dẫn đánh giá tình trạng dinh dưỡng bằng nhân trắc tại cộng đồng — Viện Dinh dưỡng Quốc gia VN (nhóm 10 đến dưới 19 tuổi)',
      referenceTable:
        'WHO Growth Reference (2007) — Bảng BMI theo tuổi (192–227 tháng; bổ sung ngoài phạm vi dưới 16 tuổi của QĐ 3777/QĐ-BYT)',
      calculationDataset: 'WHO Growth Reference (2007) — Bộ tham số LMS (61–228 tháng)',
      referenceId: 'who-bmi-for-age-2007',
      sourceUrl: URL_WHO_2007,
      minAgeMonths: 192,
      maxAgeMonths: 227,
    };
    sourceCitation =
      'Hướng dẫn nhân trắc Viện Dinh dưỡng Quốc gia VN (nhóm 10 đến dưới 19 tuổi) · Bảng BMI & tham số LMS bổ sung: WHO Growth Reference (2007) (192–227 tháng)';
  }

  return {
    ageMonths,
    sex,
    dataset,
    ageGroup,
    lms,
    sdCutoffs,
    rawSdCutoffs,
    sourceCitation,
    referenceSource,
    referenceId: referenceSource.referenceId,
  };
}

/**
 * Computes exact unrounded BMI-for-age Z-score using the official WHO (2006 & 2007) LMS method
 * with WHO's standard linear tail extension for |Z| > 3.
 */
export function calculateBmiForAge(
  rawBmi: number,
  ageMonths: number,
  sex: BiologicalSex
): {
  zScore: number;
  zScoreDisplay: string;
  zScoreBandLabel: string;
  reference: ResolvedBmiReference;
} | null {
  if (!Number.isFinite(rawBmi) || rawBmi <= 0) return null;
  const reference = resolveBmiReference(ageMonths, sex);
  if (!reference) return null;

  const [L, M, S] = reference.lms;
  const zRaw = (Math.pow(rawBmi / M, L) - 1) / (L * S);

  let zScore = zRaw;
  if (zRaw > 3) {
    const sd3pos = bmiFromLms(L, M, S, 3);
    const sd2pos = bmiFromLms(L, M, S, 2);
    const sd23pos = sd3pos - sd2pos;
    if (sd23pos > 0) {
      zScore = 3 + (rawBmi - sd3pos) / sd23pos;
    }
  } else if (zRaw < -3) {
    const sd3neg = bmiFromLms(L, M, S, -3);
    const sd2neg = bmiFromLms(L, M, S, -2);
    const sd23neg = sd2neg - sd3neg;
    if (sd23neg > 0) {
      zScore = -3 + (rawBmi - sd3neg) / sd23neg;
    }
  }

  if (!Number.isFinite(zScore)) return null;

  const zScoreBandLabel = describeZScoreBand(zScore);
  return {
    zScore,
    zScoreDisplay: formatZScoreDisplay(zScore, { ageMonths }),
    zScoreBandLabel,
    reference,
  };
}

function describeZScoreBand(z: number): string {
  const EPS = 1e-9;
  if (z < -3 - EPS) return 'Dưới −3 SD';
  if (z < -2 - EPS) return 'Từ −3 SD đến dưới −2 SD';
  if (z < -1 - EPS) return 'Từ −2 SD đến dưới −1 SD';
  if (z < -EPS) return 'Từ −1 SD đến dưới trung vị';
  if (Math.abs(z) <= EPS) return 'Đúng trung vị (0 SD)';
  if (z <= 1 + EPS) return 'Từ trung vị đến +1 SD';
  if (z <= 2 + EPS) return 'Từ trên +1 SD đến +2 SD';
  if (z <= 3 + EPS) return 'Từ trên +2 SD đến +3 SD';
  return 'Trên +3 SD';
}

/**
 * Classifies pediatric BMI-for-age using exact unrounded Z-score:
 * - Under 5 years (< 60 months, WHO Child Growth Standards 2006):
 *   < -3 SD: Gầy còm nặng | -3 to < -2 SD: Gầy còm | -2 to +1 SD: Bình thường |
 *   > +1 to +2 SD: Nguy cơ thừa cân | > +2 to +3 SD: Thừa cân | > +3 SD: Béo phì
 * - 5 to under 19 years (60–227 months, Bộ Y tế QĐ 3777/QĐ-BYT Bảng 8–9 & WHO 2007):
 *   < -3 SD: Gầy còm nặng | -3 to < -2 SD: Gầy còm | -2 to +1 SD: Bình thường |
 *   > +1 to +2 SD: Thừa cân | > +2 SD: Béo phì
 *
 * Follows WHO's boundary rule: exact Z-score lines (-3, -2, +1, +2, +3) map to the lower-risk category.
 */
export function classifyPediatricBmi(
  zScore: number,
  ageMonths: number
): {
  category: PediatricBmiCategory;
  categoryLabel: string;
  categoryDetailLabel: string;
  tone: PediatricBmiEvaluation['tone'];
} {
  const EPS = 1e-9;
  const isUnder5 = ageMonths < 60;

  if (zScore < -3 - EPS) {
    return {
      category: 'severe_thinness',
      categoryLabel: 'Gầy còm nặng',
      categoryDetailLabel: 'Gầy còm nặng (< −3 SD)',
      tone: 'severe',
    };
  }
  if (zScore < -2 - EPS) {
    return {
      category: 'thinness',
      categoryLabel: 'Gầy còm',
      categoryDetailLabel: 'Gầy còm (−3 SD đến < −2 SD)',
      tone: 'warning',
    };
  }
  if (zScore <= 1 + EPS) {
    return {
      category: 'normal',
      categoryLabel: 'Bình thường',
      categoryDetailLabel: 'Bình thường (−2 SD đến +1 SD)',
      tone: 'normal',
    };
  }

  if (isUnder5) {
    if (zScore <= 2 + EPS) {
      return {
        category: 'risk_of_overweight',
        categoryLabel: 'Nguy cơ thừa cân',
        categoryDetailLabel: 'Nguy cơ thừa cân (> +1 SD đến +2 SD)',
        tone: 'caution',
      };
    }
    if (zScore <= 3 + EPS) {
      return {
        category: 'overweight',
        categoryLabel: 'Thừa cân',
        categoryDetailLabel: 'Thừa cân (> +2 SD đến +3 SD)',
        tone: 'warning',
      };
    }
    return {
      category: 'obese',
      categoryLabel: 'Béo phì',
      categoryDetailLabel: 'Béo phì (> +3 SD)',
      tone: 'high',
    };
  }

  // 5 to under 19 years (60–227 months)
  if (zScore <= 2 + EPS) {
    return {
      category: 'overweight',
      categoryLabel: 'Thừa cân',
      categoryDetailLabel: 'Thừa cân (> +1 SD đến +2 SD)',
      tone: 'caution',
    };
  }
  return {
    category: 'obese',
    categoryLabel: 'Béo phì',
    categoryDetailLabel: 'Béo phì (> +2 SD)',
    tone: 'high',
  };
}

/**
 * Classifies adult BMI (>= 19 years) using exact unrounded `rawBmi`.
 * Only rounds BMI and healthy weight ranges when returning display values.
 */
export function classifyAdultBmi(rawBmi: number, heightM: number): BmiResult {
  const value = round1(rawBmi);

  let globalCategory: NonNullable<BmiResult['globalCategory']> = 'normal';
  let globalLabel = 'Bình thường (18.5–24.9)';
  if (rawBmi < 18.5) {
    globalCategory = 'underweight';
    globalLabel = 'Thiếu cân (<18.5)';
  } else if (rawBmi < 25) {
    globalCategory = 'normal';
    globalLabel = 'Bình thường (18.5–24.9)';
  } else if (rawBmi < 30) {
    globalCategory = 'overweight';
    globalLabel = 'Thừa cân (25.0–29.9)';
  } else {
    globalCategory = 'obese';
    globalLabel = 'Béo phì (>=30.0)';
  }

  let asianCategory: NonNullable<BmiResult['asianCategory']> = 'normal';
  let asianLabel = 'Bình thường (18.5–22.9)';
  if (rawBmi < 18.5) {
    asianCategory = 'underweight';
    asianLabel = 'Thiếu cân (<18.5)';
  } else if (rawBmi < 23.0) {
    asianCategory = 'normal';
    asianLabel = 'Bình thường (18.5–22.9)';
  } else if (rawBmi < 27.5) {
    asianCategory = 'increased_risk';
    asianLabel = 'Tăng nguy cơ theo ngưỡng châu Á (23.0–27.4)';
  } else {
    asianCategory = 'high_risk';
    asianLabel = 'Nguy cơ cao theo ngưỡng châu Á (>=27.5)';
  }

  const adultReferenceSource: BmiReferenceSource = {
    assessmentGuideline:
      'WHO Expert Consultation (2004, ngưỡng châu Á) · WHO (2010, ngưỡng quốc tế)',
    referenceTable:
      'Ngưỡng BMI người trưởng thành (≥ 19 tuổi): Châu Á 18,5 / 23,0 / 27,5 kg/m² · Quốc tế 18,5 / 25,0 / 30,0 kg/m²',
    calculationDataset: 'Công thức BMI = Cân nặng (kg) / [Chiều cao (m)]²',
    referenceId: 'who-bmi-asian-2004',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/14726171/',
    minAgeMonths: WHO_BMI_FOR_AGE_MAX_MONTH,
  };

  return {
    value,
    rawValue: rawBmi,
    evaluationMode: 'adult',
    isPediatric: false,
    displaySummaryLabel: asianLabel,
    sourceCitation: adultReferenceSource.assessmentGuideline,
    referenceSource: adultReferenceSource,
    globalCategory,
    globalLabel,
    asianCategory,
    asianLabel,
    healthyWeightRangeGlobalKg: {
      min: round1(18.5 * heightM * heightM),
      max: round1(24.9 * heightM * heightM),
    },
    healthyWeightRangeAsianKg: {
      min: round1(18.5 * heightM * heightM),
      max: round1(22.9 * heightM * heightM),
    },
  };
}

export interface CalculateBmiOptions {
  age?: number;
  ageExtraMonths?: number | null;
  birthDate?: string | null;
  biologicalSex?: BiologicalSex;
  referenceDate?: Date;
}

/**
 * Unified BMI entry point:
 * - Adults (>= 19 years, or when `options.age` is omitted for backward compatibility):
 *   applies adult WHO Asian/Global BMI classification & reference weight ranges.
 * - Children & adolescents (< 19 years):
 *   applies pediatric BMI-for-age (BAZ) by exact age in months and biological sex.
 *   Never falls back to adult 18.5/23/27.5 thresholds or adult healthy weight ranges;
 *   if exact month age or sex is missing/out-of-range, returns explicit `insufficient_data`.
 */
export function calculateBmi(
  weightKg: number,
  heightCm: number,
  options?: CalculateBmiOptions
): BmiResult {
  const { rawValue, roundedValue, heightM } = calculateBmiValue(weightKg, heightCm);

  const hasPediatricAge =
    options?.age !== undefined &&
    Number.isFinite(options.age) &&
    options.age < PEDIATRIC_BMI_UPPER_AGE_YEARS;

  if (!hasPediatricAge) {
    return classifyAdultBmi(rawValue, heightM);
  }

  const safeAge = options!.age!;
  const sex = options?.biologicalSex ?? null;
  const ageMonths = resolveAgeInMonths({
    age: safeAge,
    ageExtraMonths: options?.ageExtraMonths,
    birthDate: options?.birthDate,
    referenceDate: options?.referenceDate,
  });

  const inferredAgeGroup: PediatricBmiEvaluation['ageGroup'] =
    safeAge < 5 ? 'under_5' : safeAge < 10 ? '5_to_10' : '10_to_19';

  if (ageMonths === null || !sex) {
    const missingDataMessage = !sex
      ? `BMI hiện tại là ${formatViDecimal(roundedValue, 1)} kg/m². Cần bổ sung giới tính và tháng tuổi để đánh giá chính xác BMI theo tuổi và giới tính.`
      : `BMI hiện tại là ${formatViDecimal(roundedValue, 1)} kg/m². Cần bổ sung tháng tuổi (0–11 tháng) hoặc ngày sinh để đánh giá chính xác BMI theo tuổi và giới tính.`;

    const missingRefSource: BmiReferenceSource =
      safeAge < 5
        ? {
            assessmentGuideline:
              'Hướng dẫn đánh giá tình trạng dinh dưỡng trẻ dưới 5 tuổi (Bộ Y tế / Viện Dinh dưỡng VN · QĐ 3777/QĐ-BYT, 2024)',
            referenceTable: 'WHO Child Growth Standards (2006) — Bảng BMI theo tuổi (24–59 tháng)',
            calculationDataset: 'WHO Child Growth Standards (2006) — Bộ tham số LMS (24–60 tháng)',
            referenceId: 'who-bmi-for-age-2006',
            sourceUrl: URL_WHO_2006,
            minAgeMonths: 24,
            maxAgeMonths: 59,
          }
        : safeAge === 5
        ? {
            assessmentGuideline:
              'Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Bảng 8 & Bảng 9)',
            referenceTable:
              'WHO Child Growth Standards (2006, mốc 60 tháng) & Bộ Y tế QĐ 3777/QĐ-BYT Phụ lục 6 Mục 7.6.1/7.6.2 (từ 61 tháng)',
            calculationDataset: 'WHO Child Growth Standards (2006, 60 tháng) / WHO Growth Reference (2007, từ 61 tháng)',
            referenceId: 'vn-moh-3777-2024',
            sourceUrl: URL_QD_3777_BYT,
            minAgeMonths: 60,
            maxAgeMonths: 71,
          }
        : safeAge < 16
        ? {
            assessmentGuideline:
              'Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Bảng 8 & Bảng 9)',
            referenceTable:
              'Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Phụ lục 6, Mục 7.6.1/7.6.2, 61–191 tháng)',
            calculationDataset: 'WHO Growth Reference (2007) — Bộ tham số LMS (61–228 tháng)',
            referenceId: 'vn-moh-3777-2024',
            sourceUrl: URL_QD_3777_BYT,
            tableSection: 'Phụ lục 6, Mục 7.6.1/7.6.2',
            minAgeMonths: VDD_3777_BMI_TABLE_MIN_MONTH,
            maxAgeMonths: VDD_3777_BMI_TABLE_MAX_MONTH,
          }
        : {
            assessmentGuideline:
              'Hướng dẫn nhân trắc Viện Dinh dưỡng Quốc gia VN (nhóm 10 đến dưới 19 tuổi)',
            referenceTable: 'WHO Growth Reference (2007) — Bảng BMI theo tuổi (192–227 tháng)',
            calculationDataset: 'WHO Growth Reference (2007) — Bộ tham số LMS (61–228 tháng)',
            referenceId: 'who-bmi-for-age-2007',
            sourceUrl: URL_WHO_2007,
            minAgeMonths: 192,
            maxAgeMonths: 227,
          };

    const missingSourceCitation =
      safeAge < 5
        ? 'WHO Child Growth Standards (2006) — BMI theo tuổi (24–59 tháng) · Hướng dẫn QĐ 3777/QĐ-BYT (2024)'
        : safeAge === 5
        ? 'Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Bảng 8, 9) · WHO (2006, mốc 60 tháng) & Phụ lục 6 QĐ 3777/QĐ-BYT / WHO (2007, từ 61 tháng)'
        : safeAge < 16
        ? 'Bộ Y tế / Viện Dinh dưỡng VN (QĐ 3777/QĐ-BYT, 2024 — Bảng 8, 9 & Phụ lục 6, Mục 7.6) · WHO (2007)'
        : 'Hướng dẫn nhân trắc Viện Dinh dưỡng Quốc gia VN (10 đến dưới 19 tuổi) · WHO Growth Reference (2007)';

    const pediatric: PediatricBmiEvaluation = {
      status: 'insufficient_data',
      ageGroup: inferredAgeGroup,
      ageMonths: null,
      sex,
      zScore: null,
      zScoreDisplay: null,
      zScoreBandLabel: null,
      category: null,
      categoryLabel: 'Chưa đủ dữ liệu tháng tuổi',
      categoryDetailLabel: 'Chưa đủ dữ liệu để phân loại BMI theo tuổi và giới tính',
      tone: 'neutral',
      methodLabel: 'BMI theo tuổi và giới tính (BAZ)',
      sourceCitation: missingSourceCitation,
      referenceSource: missingRefSource,
      referenceId: missingRefSource.referenceId,
      sdCutoffs: null,
      rawSdCutoffs: null,
      missingDataMessage,
    };

    return {
      value: roundedValue,
      rawValue,
      evaluationMode: 'pediatric_missing_months',
      isPediatric: true,
      displaySummaryLabel: pediatric.categoryLabel,
      sourceCitation: pediatric.sourceCitation,
      referenceSource: missingRefSource,
      pediatric,
      globalCategory: null,
      globalLabel: pediatric.categoryLabel,
      asianCategory: null,
      asianLabel: pediatric.categoryLabel,
      healthyWeightRangeGlobalKg: null,
      healthyWeightRangeAsianKg: null,
    };
  }

  // If DOB yields >= 228 months (>= 19 years), route seamlessly to adult BMI
  if (ageMonths >= WHO_BMI_FOR_AGE_MAX_MONTH) {
    return classifyAdultBmi(rawValue, heightM);
  }

  const baz = calculateBmiForAge(rawValue, ageMonths, sex);
  if (!baz) {
    const missingDataMessage = `BMI hiện tại là ${formatViDecimal(roundedValue, 1)} kg/m². Tháng tuổi (${ageMonths} tháng) nằm ngoài phạm vi bảng chuẩn BMI theo tuổi đang tích hợp (24–227 tháng).`;
    const outOfRangeRefSource: BmiReferenceSource = {
      assessmentGuideline: 'Ngoài phạm vi bảng chuẩn BMI theo tuổi đang tích hợp (24–227 tháng)',
      referenceTable: 'Chưa có bảng tham chiếu phù hợp cho tháng tuổi đã nhập',
      calculationDataset: 'Chưa áp dụng bộ tham số LMS',
      referenceId: 'who-bmi-for-age-2006',
    };
    const pediatric: PediatricBmiEvaluation = {
      status: 'insufficient_data',
      ageGroup: inferredAgeGroup,
      ageMonths,
      sex,
      zScore: null,
      zScoreDisplay: null,
      zScoreBandLabel: null,
      category: null,
      categoryLabel: 'Ngoài phạm vi bảng chuẩn',
      categoryDetailLabel: 'Chưa có dữ liệu bảng chuẩn cho tháng tuổi này',
      tone: 'neutral',
      methodLabel: 'BMI theo tuổi và giới tính (BAZ)',
      sourceCitation: 'Chưa có bảng chuẩn phù hợp cho tháng tuổi đã nhập',
      referenceSource: outOfRangeRefSource,
      referenceId: 'who-bmi-for-age-2006',
      sdCutoffs: null,
      rawSdCutoffs: null,
      missingDataMessage,
    };

    return {
      value: roundedValue,
      rawValue,
      evaluationMode: 'pediatric_missing_months',
      isPediatric: true,
      displaySummaryLabel: pediatric.categoryLabel,
      sourceCitation: pediatric.sourceCitation,
      referenceSource: outOfRangeRefSource,
      pediatric,
      globalCategory: null,
      globalLabel: pediatric.categoryLabel,
      asianCategory: null,
      asianLabel: pediatric.categoryLabel,
      healthyWeightRangeGlobalKg: null,
      healthyWeightRangeAsianKg: null,
    };
  }

  const cls = classifyPediatricBmi(baz.zScore, ageMonths);
  const pediatric: PediatricBmiEvaluation = {
    status: 'evaluated',
    ageGroup: baz.reference.ageGroup,
    ageMonths,
    sex,
    zScore: baz.zScore,
    zScoreDisplay: baz.zScoreDisplay,
    zScoreBandLabel: baz.zScoreBandLabel,
    category: cls.category,
    categoryLabel: cls.categoryLabel,
    categoryDetailLabel: cls.categoryDetailLabel,
    tone: cls.tone,
    methodLabel: 'BMI theo tuổi và giới tính (BAZ)',
    sourceCitation: baz.reference.sourceCitation,
    referenceSource: baz.reference.referenceSource,
    referenceId: baz.reference.referenceId,
    sdCutoffs: baz.reference.sdCutoffs,
    rawSdCutoffs: baz.reference.rawSdCutoffs,
  };

  return {
    value: roundedValue,
    rawValue,
    evaluationMode: ageMonths < 60 ? 'pediatric_under5' : 'pediatric_5_to_19',
    isPediatric: true,
    displaySummaryLabel: `${cls.categoryLabel} (${baz.zScoreBandLabel})`,
    sourceCitation: baz.reference.sourceCitation,
    referenceSource: baz.reference.referenceSource,
    pediatric,
    globalCategory: null,
    globalLabel: cls.categoryDetailLabel,
    asianCategory: null,
    asianLabel: cls.categoryDetailLabel,
    healthyWeightRangeGlobalKg: null,
    healthyWeightRangeAsianKg: null,
  };
}
