import { getActivityLevelById } from '../../data/activityLevels';
import { TdeeResult } from '../../types/nutrition';
import { ActivityLevelId } from '../../types/user';

export function calculateTdee(reeKcal: number, activityLevel: ActivityLevelId): TdeeResult {
  const level = getActivityLevelById(activityLevel);
  const tdee = Math.round(reeKcal * level.factor);

  return {
    kcal: tdee,
    activityFactor: level.factor,
    maintenanceKcal: tdee,
  };
}
