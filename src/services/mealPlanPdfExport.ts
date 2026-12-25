import { APP_VERSION_TAG } from '../config/appVersion';
import { MEAL_TYPE_LABELS } from '../lib/diary/diaryEngine';
import { MealTypeId } from '../types/diary';
import { MealPlan, MealPlanDay, PlannedMeal } from '../types/mealPlan';
import { UserProfile } from '../types/user';

const ALL_MEAL_ORDER: MealTypeId[] = [
  'breakfast',
  'morning_snack',
  'lunch',
  'afternoon_snack',
  'dinner',
  'evening_snack',
];

const WEEKDAY_FULL_VI = [
  'Chủ Nhật',
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
];

export const MEAL_COLUMN_BG: Record<MealTypeId, string> = {
  breakfast: '#EEF6FC',
  morning_snack: '#F6F0FA',
  lunch: '#EDF7F1',
  afternoon_snack: '#F6F0FA',
  dinner: '#FFF5E8',
  evening_snack: '#F6F0FA',
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatVietnameseDayLabel(dateStr: string): {
  weekday: string;
  dateFormatted: string;
} {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  return {
    weekday: WEEKDAY_FULL_VI[dt.getDay()] ?? '',
    dateFormatted: `${String(d || 1).padStart(2, '0')}/${String(m || 1).padStart(2, '0')}/${y || ''}`,
  };
}

export function getOrderedMealColumns(mealPlan: MealPlan): MealTypeId[] {
  const present = new Set<MealTypeId>();
  for (const day of mealPlan.days) {
    for (const meal of day.meals) {
      present.add(meal.mealType);
    }
  }
  return ALL_MEAL_ORDER.filter((mt) => present.has(mt));
}

export type MealPdfCellState =
  | { kind: 'skipped'; label: 'Đã bỏ bữa' }
  | { kind: 'empty'; label: 'Chưa có món' }
  | {
      kind: 'items';
      items: Array<{
        id: string;
        name: string;
        weightG: number;
        servingText?: string;
        isLynaProduct?: boolean;
        hasIncompleteMacros?: boolean;
      }>;
    };

/**
 * Single source of truth for both PDF preview modal and printable HTML:
 * Always evaluates `status === 'skipped'` BEFORE `items.length === 0` so an empty skipped meal
 * consistently renders as "Đã bỏ bữa", while an active meal with no items renders as "Chưa có món".
 */
export function resolveMealPdfCell(meal: PlannedMeal | undefined): MealPdfCellState {
  if (!meal) return { kind: 'empty', label: 'Chưa có món' };
  if (meal.status === 'skipped') return { kind: 'skipped', label: 'Đã bỏ bữa' };
  if (meal.items.length === 0) return { kind: 'empty', label: 'Chưa có món' };
  return {
    kind: 'items',
    items: meal.items.map((it) => {
      const isServingOnly = !it.lynaProductSnapshot && it.portion.portionId === 'vdd-serving-1';
      const servingQty = Math.round((it.portion.weightG / 100) * 10) / 10;
      return {
        id: it.stableItemId,
        name: it.foodSnapshot.name,
        weightG: it.portion.weightG,
        servingText:
          it.lynaProductSnapshot?.servingDisplayLabel ??
          (isServingOnly ? `${servingQty} suất` : undefined),
        isLynaProduct: Boolean(it.lynaProductSnapshot),
        hasIncompleteMacros:
          Boolean(it.incompleteMacros) ||
          it.nutritionSnapshot.proteinG === null ||
          it.nutritionSnapshot.carbohydrateG === null ||
          it.nutritionSnapshot.fatG === null,
      };
    }),
  };
}

export function formatMealCellLines(meal: PlannedMeal | undefined): string[] {
  const cell = resolveMealPdfCell(meal);
  if (cell.kind === 'skipped' || cell.kind === 'empty') return [cell.label];
  return cell.items.map((it) =>
    it.servingText ? `${it.name} (${it.servingText})` : `${it.name} ${it.weightG}g`
  );
}

export interface MealPlanWeekChunk {
  weekNumber: number;
  startDate: string;
  endDate: string;
  days: MealPlanDay[];
}

export function chunkMealPlanByWeeks(mealPlan: MealPlan): MealPlanWeekChunk[] {
  const weeks: MealPlanWeekChunk[] = [];
  for (let i = 0; i < mealPlan.days.length; i += 7) {
    const slice = mealPlan.days.slice(i, i + 7);
    if (slice.length === 0) continue;
    weeks.push({
      weekNumber: Math.floor(i / 7) + 1,
      startDate: slice[0].date,
      endDate: slice[slice.length - 1].date,
      days: slice,
    });
  }
  return weeks;
}

export type MissingMacroLabel = 'Protein' | 'Carbohydrate' | 'Lipid';

const MISSING_MACRO_ORDER: MissingMacroLabel[] = ['Protein', 'Carbohydrate', 'Lipid'];

export function getWeekMissingMacros(days: MealPlanDay[]): MissingMacroLabel[] {
  const missing = new Set<MissingMacroLabel>();
  for (const day of days) {
    for (const meal of day.meals) {
      if (meal.status === 'skipped') continue;
      for (const it of meal.items) {
        if (it.nutritionSnapshot.proteinG === null) missing.add('Protein');
        if (it.nutritionSnapshot.carbohydrateG === null) missing.add('Carbohydrate');
        if (it.nutritionSnapshot.fatG === null) missing.add('Lipid');
      }
    }
  }
  return MISSING_MACRO_ORDER.filter((label) => missing.has(label));
}

export function formatMissingMacroFooterText(missing: MissingMacroLabel[]): string | null {
  if (missing.length === 0) return null;
  return `Món đánh dấu * chưa công bố đủ ${missing.join(', ')} (giá trị thiếu giữ nguyên Chưa có dữ liệu, không quy đổi thành 0); tổng và chênh lệch với mục tiêu chỉ tính trên phần dữ liệu đã biết.`;
}

/**
 * Builds a clean A4-landscape printable HTML document for a 7-, 14-, or 30-day meal plan,
 * chunked cleanly by week (1 week per A4 landscape page) with strictly:
 * Day, Meal columns, and Food + Portion (g) per meal.
 */
export function buildMealPlanPrintHtml(
  mealPlan: MealPlan,
  profile?: Pick<UserProfile, 'name'>
): string {
  const columns = getOrderedMealColumns(mealPlan);
  const weeks = chunkMealPlanByWeeks(mealPlan);
  const startFmt = formatVietnameseDayLabel(mealPlan.startDate).dateFormatted;
  const endFmt = formatVietnameseDayLabel(mealPlan.endDate).dateFormatted;
  const ownerPart = profile?.name?.trim() ? `${escapeHtml(profile.name.trim())} · ` : '';

  const headerCells = columns
    .map((mt) => `<th>${escapeHtml(MEAL_TYPE_LABELS[mt].toUpperCase())}</th>`)
    .join('');

  const weekSectionsHtml = weeks
    .map((week, wIdx) => {
      const weekStartFmt = formatVietnameseDayLabel(week.startDate).dateFormatted;
      const weekEndFmt = formatVietnameseDayLabel(week.endDate).dateFormatted;
      const isLastWeek = wIdx === weeks.length - 1;
      const weekTitle =
        weeks.length > 1
          ? `THỰC ĐƠN ${mealPlan.durationDays} NGÀY — TUẦN ${week.weekNumber}/${weeks.length}`
          : `THỰC ĐƠN ${mealPlan.durationDays} NGÀY`;
      const weekSub =
        weeks.length > 1
          ? `${ownerPart}Tuần ${week.weekNumber} (${escapeHtml(weekStartFmt)} – ${escapeHtml(weekEndFmt)}) · Toàn lộ trình: ${escapeHtml(startFmt)} – ${escapeHtml(endFmt)} · LYNA NUTRITION`
          : `${ownerPart}Thời gian áp dụng: ${escapeHtml(startFmt)} – ${escapeHtml(endFmt)} · LYNA NUTRITION`;

      const weekMissingMacros = getWeekMissingMacros(week.days);
      const missingMacroText = formatMissingMacroFooterText(weekMissingMacros);

      const bodyRows = week.days
        .map((day: MealPlanDay) => {
          const { weekday, dateFormatted } = formatVietnameseDayLabel(day.date);
          const mealCells = columns
            .map((mt) => {
              const meal = day.meals.find((m) => m.mealType === mt);
              const bg = MEAL_COLUMN_BG[mt] ?? '#FFFFFF';
              const cell = resolveMealPdfCell(meal);
              if (cell.kind === 'skipped') {
                return `<td style="background:#f8fafc;color:#64748b;font-style:italic;">${cell.label}</td>`;
              }
              if (cell.kind === 'empty') {
                return `<td style="background:${bg};color:#64748b;font-style:italic;">${cell.label}</td>`;
              }
              const itemsHtml = cell.items
                .map((it) => {
                  const mark = it.hasIncompleteMacros ? '<sup>*</sup>' : '';
                  return it.servingText
                    ? `<div class="dish-line">${escapeHtml(it.name)} <strong>${escapeHtml(it.servingText)}</strong>${
                        it.isLynaProduct ? ' <em>[SP Lyna]</em>' : ''
                      }${mark}</div>`
                    : `<div class="dish-line">${escapeHtml(it.name)} <strong>${it.weightG}g</strong>${mark}</div>`;
                })
                .join('');
              return `<td style="background:${bg};">${itemsHtml}</td>`;
            })
            .join('');

          return `
            <tr>
              <td class="day-col">
                <div class="day-name">${escapeHtml(weekday)}</div>
                <div class="day-date">${escapeHtml(dateFormatted)}</div>
              </td>
              ${mealCells}
            </tr>
          `;
        })
        .join('');

      const missingMacroFooterNote = missingMacroText
        ? `<p class="sheet-footer" style="color:#8c5d12;margin-top:3px;"><strong>* Lưu ý dữ liệu chưa đầy đủ:</strong> ${escapeHtml(
            missingMacroText
          )}</p>`
        : '';

      return `
        <section class="week-page${isLastWeek ? ' last-page' : ''}">
          <div class="sheet-header">
            <h1 class="sheet-title">${weekTitle}</h1>
            <p class="sheet-sub">${weekSub}</p>
          </div>
          <table>
            <thead>
              <tr>
                <th class="day-head">NGÀY</th>
                ${headerCells}
              </tr>
            </thead>
            <tbody>
              ${bodyRows}
            </tbody>
          </table>
          ${missingMacroFooterNote}
          <p class="sheet-footer">
            Khẩu phần tính theo gram thực phẩm theo trạng thái hiển thị trong thực đơn · Xuất từ LYNA NUTRITION ${escapeHtml(APP_VERSION_TAG)} (Lyna Pharmtech).
          </p>
        </section>
      `;
    })
    .join('');

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Thực đơn ${mealPlan.durationDays} ngày (${startFmt} - ${endFmt}) - LYNA NUTRITION ${escapeHtml(APP_VERSION_TAG)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 landscape;
      margin: 8mm 10mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Be Vietnam Pro', system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #ffffff;
    }
    .sheet-header {
      text-align: center;
      margin-bottom: 8px;
    }
    .sheet-title {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #176B57;
      text-transform: uppercase;
    }
    .sheet-sub {
      margin: 3px 0 0;
      font-size: 10.5px;
      color: #475569;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 10.5px;
      line-height: 1.36;
    }
    thead th {
      background: #176B57;
      color: #ffffff;
      font-weight: 700;
      text-align: center;
      padding: 6.5px 6px;
      border: 1px solid #cbd5e1;
      font-size: 10.5px;
      letter-spacing: 0.03em;
    }
    thead th.day-head {
      width: 80px;
    }
    tbody tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    tbody td {
      vertical-align: top;
      padding: 5px 7px;
      border: 1px solid #cbd5e1;
      word-wrap: break-word;
    }
    td.day-col {
      background: #f8fafc;
      text-align: center;
      vertical-align: middle;
      width: 80px;
    }
    .day-name {
      font-weight: 700;
      font-size: 11px;
      color: #0f172a;
    }
    .day-date {
      font-size: 9.5px;
      color: #64748b;
      margin-top: 2px;
    }
    .dish-line {
      margin-bottom: 2px;
    }
    .dish-line:last-child {
      margin-bottom: 0;
    }
    .sheet-footer {
      margin-top: 6px;
      font-size: 9px;
      color: #64748b;
      text-align: center;
    }
    .week-page {
      break-after: page;
      page-break-after: always;
    }
    .week-page.last-page {
      break-after: auto;
      page-break-after: auto;
    }
  </style>
</head>
<body>
  ${weekSectionsHtml}
</body>
</html>`;
}

/**
 * Triggers native browser Print / Save-as-PDF for ONLY the formatted 7-day menu table
 * via an isolated hidden iframe (avoids popup blockers and excludes app chrome).
 */
export function printMealPlanPdf(
  mealPlan: MealPlan,
  profile?: Pick<UserProfile, 'name'>
): boolean {
  if (typeof document === 'undefined') return false;
  const html = buildMealPlanPrintHtml(mealPlan, profile);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 600);
  };

  iframe.contentWindow.onafterprint = cleanup;
  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(cleanup, 2500);
    }
  }, 250);

  return true;
}
