/**
 * Normalizes verbose nutrition reference citations into concise "Tên nguồn (Năm)" form,
 * omitting page numbers, table numbers, appendices, and PDF page counts.
 *
 * Example:
 * "Viện Dinh dưỡng Quốc gia VN (Phiên bản 2026 · bản PDF 258 trang) · Bảng 10 (tr. 41) và Phụ lục 3.3 (tr. 188)"
 * -> "Viện Dinh dưỡng Quốc gia VN (2026)"
 */
export function formatShortSourceCitation(rawSource: string | null | undefined): string {
  const s = (rawSource ?? '').trim();
  if (!s) return 'Viện Dinh dưỡng Quốc gia VN (2025)';

  const lower = s.toLowerCase();

  // Extract explicit 4-digit year if present
  const yearMatch = s.match(/\b(19\d{2}|20\d{2})\b/);
  const year = yearMatch ? yearMatch[1] : null;

  if (lower.includes('efsa') && lower.includes('fao')) {
    return `EFSA / FAO-WHO (${year ?? '2010'})`;
  }
  if (lower.includes('efsa')) {
    return `EFSA (${year ?? '2010'})`;
  }
  if (lower.includes('fao/who') || lower.includes('fao-who')) {
    return `FAO/WHO (${year ?? '2010'})`;
  }
  if (lower.includes('fao/infoods') || lower.includes('vietnamese food composition')) {
    return `FAO/INFOODS (${year ?? '2017'})`;
  }
  if (lower.includes('nasem') || lower.includes('iom')) {
    if (s.includes('2002/2005')) return 'NASEM DRI (2002–2005)';
    return year ? `NASEM DRI (${year})` : 'NASEM DRI (2005–2019)';
  }
  if (lower.includes('usda')) {
    return `USDA SR Legacy (${year ?? '2018'})`;
  }
  if (lower.includes('who')) {
    return `WHO (${year ?? '2012'})`;
  }
  if (lower.includes('nhật bản')) {
    return `Nhật Bản (${year ?? '2020'})`;
  }
  if (
    lower.includes('viện dinh dưỡng') ||
    lower.includes('vdd') ||
    lower.includes('bảng ') ||
    lower.includes('phụ lục') ||
    lower.includes('mục 3.5.3') ||
    lower.includes('258 trang')
  ) {
    const has2026 = lower.includes('2026') || lower.includes('258 trang');
    const has2025Context =
      lower.includes('2025') ||
      lower.includes('bảng 8–9') ||
      lower.includes('phụ lục 3 ·');
    if (has2026 && has2025Context) {
      return 'Viện Dinh dưỡng Quốc gia VN (2025) · Omega-6: Viện Dinh dưỡng Quốc gia VN (2026)';
    }
    if (has2026) {
      return 'Viện Dinh dưỡng Quốc gia VN (2026)';
    }
    return 'Viện Dinh dưỡng Quốc gia VN (2025)';
  }

  // Fallback: strip page/table/appendix/PDF locators while preserving Name (Year)
  const stripped = s
    .replace(/·\s*(bảng|phụ lục|mục)\b[^·]*/gi, '')
    .replace(/\(phần[^)]*\)|\(tr\.[^)]*\)|\(mục[^)]*\)|\(bản pdf[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  return stripped || s;
}

/**
 * Cleans explanatory UI notes so they do not show page numbers, table numbers, or appendix locators.
 */
export function stripCitationLocatorsFromNote(note: string | null | undefined): string {
  const s = (note ?? '').trim();
  if (!s) return '';
  return s
    .replace(/VDD\s*\(\s*Mục\s*[\d.]+\s*,\s*tr\.\s*[\d–-]+;\s*/gi, 'Viện Dinh dưỡng Quốc gia VN (2025) (')
    .replace(/VDD\s*\(\s*(?:Mục\s*[\d.]+\s*,\s*)?tr\.\s*[\d–-]+\s*\)/gi, 'Viện Dinh dưỡng Quốc gia VN (2025)')
    .replace(/Bảng\s*\d+(?:[–-]\d+)?\s*(?:&|và)?\s*(?:Phụ lục\s*[\d.]+)?\s*VDD\s*\([^)]*\)\s*:?\s*/gi, 'Viện Dinh dưỡng Quốc gia VN (2025): ')
    .replace(/Tài liệu VDD\s*\(tr\.\s*[\d–-]+\)/gi, 'Tài liệu Viện Dinh dưỡng Quốc gia VN (2025)')
    .replace(/\(Bảng\s*\d+[^)]*\)/gi, '')
    .replace(/\(Phụ lục[^)]*\)/gi, '')
    .replace(/\(tài liệu tham khảo số \d+ trong VDD\)/gi, '')
    .replace(/\(tr\.\s*[\d–-]+\)/gi, '')
    .replace(/\bVDD 2025\b/g, 'Viện Dinh dưỡng Quốc gia VN (2025)')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
