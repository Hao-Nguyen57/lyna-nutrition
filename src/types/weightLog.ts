export interface WeightLogEntry {
  id: string;
  /** Local date YYYY-MM-DD */
  date: string;
  /** Local time HH:mm (24h, e.g. "07:30") */
  time: string;
  /** Weight in kg (10..250) */
  weightKg: number;
  note?: string;
  createdAt: string;
}

export type WeightChartViewMode = 'day' | 'month' | 'year' | 'custom';
