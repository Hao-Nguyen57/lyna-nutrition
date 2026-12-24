export interface WeightLogEntry {
  id: string;
  /** Local date YYYY-MM-DD (validated calendar date, never future) */
  date: string;
  /** Local time HH:mm (24h, 00:00..23:59) */
  time: string;
  /** Weight in kg (10..250) */
  weightKg: number;
  note?: string;
  /** True when this entry was explicitly synced into UserProfile.weightKg at save time */
  syncedToProfile?: boolean;
  /** UserProfile.weightKg right before this entry synced into Profile (for restoring when sole synced entry is deleted) */
  previousProfileWeightKg?: number;
  createdAt: string;
}

export type WeightChartViewMode = 'day' | 'month' | 'year' | 'custom';
