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

export function formatMealCellLines(meal: PlannedMeal | undefined): string[] {
  if (!meal) return [];
  if (meal.status === 'skipped') return ['Đã bỏ bữa'];
  if (meal.items.length === 0) return ['Chưa có món'];
  return meal.items.map((it) => `${it.foodSnapshot.name} ${it.portion.weightG}g`);
}

/**
 * Builds a clean A4-landscape printable HTML document for the 7-day meal plan,
 * inspired by the reference Vietnamese weekly menu table.
 * Contains strictly: Day, Meal columns, and Food + Portion (g) per meal.
 */
export function buildMealPlanPrintHtml(
  mealPlan: MealPlan,
  profile?: Pick<UserProfile, 'name'>
): string {
  const columns = getOrderedMealColumns(mealPlan);
  const startFmt = formatVietnameseDayLabel(mealPlan.startDate).dateFormatted;
  const endFmt = formatVietnameseDayLabel(mealPlan.endDate).dateFormatted;
  const ownerPart = profile?.name?.trim() ? `${escapeHtml(profile.name.trim())} · ` : '';

  const headerCells = columns
    .map((mt) => `<th>${escapeHtml(MEAL_TYPE_LABELS[mt].toUpperCase())}</th>`)
    .join('');

  const bodyRows = mealPlan.days
    .map((day: MealPlanDay) => {
      const { weekday, dateFormatted } = formatVietnameseDayLabel(day.date);
      const mealCells = columns
        .map((mt) => {
          const meal = day.meals.find((m) => m.mealType === mt);
          const bg = MEAL_COLUMN_BG[mt] ?? '#FFFFFF';
          if (!meal || meal.items.length === 0) {
            return `<td style="background:${bg};color:#64748b;font-style:italic;">Chưa có món</td>`;
          }
          if (meal.status === 'skipped') {
            return `<td style="background:#f8fafc;color:#64748b;font-style:italic;">Đã bỏ bữa</td>`;
          }
          const itemsHtml = meal.items
            .map(
              (it) =>
                `<div class="dish-line">${escapeHtml(it.foodSnapshot.name)} <strong>${it.portion.weightG}g</strong></div>`
            )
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

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Thực đơn ${mealPlan.durationDays} ngày (${startFmt} - ${endFmt}) - LYNA NUTRITION</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 landscape;
      margin: 10mm 11mm;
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
      margin-bottom: 12px;
    }
    .sheet-title {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #176B57;
      text-transform: uppercase;
    }
    .sheet-sub {
      margin: 4px 0 0;
      font-size: 11px;
      color: #475569;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-size: 11px;
      line-height: 1.42;
    }
    thead th {
      background: #176B57;
      color: #ffffff;
      font-weight: 700;
      text-align: center;
      padding: 8px 6px;
      border: 1px solid #cbd5e1;
      font-size: 11px;
      letter-spacing: 0.03em;
    }
    thead th.day-head {
      width: 82px;
    }
    tbody tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    tbody td {
      vertical-align: top;
      padding: 7px 8px;
      border: 1px solid #cbd5e1;
      word-wrap: break-word;
    }
    td.day-col {
      background: #f8fafc;
      text-align: center;
      vertical-align: middle;
      width: 82px;
    }
    .day-name {
      font-weight: 700;
      font-size: 11.5px;
      color: #0f172a;
    }
    .day-date {
      font-size: 10px;
      color: #64748b;
      margin-top: 2px;
    }
    .dish-line {
      margin-bottom: 3px;
    }
    .dish-line:last-child {
      margin-bottom: 0;
    }
    .sheet-footer {
      margin-top: 10px;
      font-size: 9.5px;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="sheet-header">
    <h1 class="sheet-title">THỰC ĐƠN ${mealPlan.durationDays} NGÀY</h1>
    <p class="sheet-sub">${ownerPart}Thời gian áp dụng: ${escapeHtml(startFmt)} – ${escapeHtml(endFmt)} · LYNA NUTRITION</p>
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
  <p class="sheet-footer">
    Khẩu phần tính theo gram thực phẩm theo trạng thái hiển thị trong thực đơn · Xuất từ LYNA NUTRITION (Lyna Pharmtech).
  </p>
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
