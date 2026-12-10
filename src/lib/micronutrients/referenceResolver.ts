import { MICRONUTRIENT_DEFINITIONS } from '../../data/micronutrientDefinitions';
import {
  MICRONUTRIENT_REFERENCE_SET_VERSION,
  NUTRIENT_REFERENCES_V3,
} from '../../data/micronutrientReferences';
import {
  DailyMicronutrientReferenceSnapshot,
  MicronutrientId,
  MicronutrientTargetSnapshotEntry,
  NutrientReference,
} from '../../types/micronutrients';
import { UserProfile } from '../../types/user';

/**
 * Evaluates whether automatic adult micronutrient/water targets apply to this profile.
 * v0.3 targets healthy adults (>= 19 years) without special clinical/physiological conditions.
 * Never guesses physiological state from age/sex alone.
 */
export function evaluateMicronutrientEligibility(profile: UserProfile): {
  eligible: boolean;
  reason: string | null;
} {
  if (!Number.isFinite(profile.age) || profile.age < 19) {
    return {
      eligible: false,
      reason:
        'Hồ sơ dưới 19 tuổi nằm ngoài phạm vi mốc người trưởng thành của v0.3. Bạn vẫn có thể ghi nhật ký và xem tổng lượng đã ghi; mốc tham chiếu và gợi ý tự động được tạm tắt.',
    };
  }
  if (profile.specialCondition !== 'none') {
    const labelMap: Record<UserProfile['specialCondition'], string> = {
      none: '',
      pregnant: 'thai kỳ',
      breastfeeding: 'đang cho con bú',
      medical_condition: 'bệnh lý cần chế độ dinh dưỡng đặc biệt',
      eating_disorder_risk: 'nguy cơ rối loạn ăn uống',
    };
    return {
      eligible: false,
      reason: `Hồ sơ thuộc nhóm ${labelMap[profile.specialCondition]} chưa có bảng mốc tự động trong v0.3. Bạn vẫn có thể ghi nhật ký và xem tổng đã ghi; mốc tự động và gợi ý đã được tắt để đảm bảo an toàn.`,
    };
  }
  if (profile.fluidOrElectrolyteRestriction) {
    return {
      eligible: false,
      reason:
        'Hồ sơ có chỉ định hạn chế dịch hoặc điện giải (natri/kali). Hệ thống vẫn ghi nhật ký và hiển thị tổng đã ghi, nhưng tạm tắt mốc tự động và gợi ý thực phẩm/nước để tuân thủ chỉ định y tế.',
    };
  }
  return { eligible: true, reason: null };
}

function matchAgeSex(
  ref: NutrientReference,
  age: number,
  sex: 'male' | 'female'
): boolean {
  const ageInt = Math.floor(age);
  if (ageInt < ref.ageMin || ageInt > ref.ageMax) return false;
  return ref.referenceSex === 'all' || ref.referenceSex === sex;
}

export function resolveNutrientReferenceForProfile(
  nutrientId: MicronutrientId | 'total_water',
  age: number,
  sex: 'male' | 'female',
  kindFilter: 'primary' | 'ul'
): NutrientReference | null {
  const matches = NUTRIENT_REFERENCES_V3.filter((r) => {
    if (r.nutrientId !== nutrientId) return false;
    if (kindFilter === 'ul' && r.kind !== 'UL') return false;
    if (kindFilter === 'primary' && r.kind === 'UL') return false;
    return matchAgeSex(r, age, sex);
  });
  if (matches.length === 0) return null;
  // Prefer sex-specific match over 'all' if both exist
  return matches.find((m) => m.referenceSex === sex) ?? matches[0];
}

export function buildDailyMicronutrientReferenceSnapshot(
  profile: UserProfile
): DailyMicronutrientReferenceSnapshot {
  const eligibility = evaluateMicronutrientEligibility(profile);
  const safeAge = Number.isFinite(profile.age) ? profile.age : 0;
  const sex = profile.biologicalSex;

  const references = {} as Record<MicronutrientId, MicronutrientTargetSnapshotEntry>;
  for (const def of MICRONUTRIENT_DEFINITIONS) {
    if (!eligibility.eligible) {
      references[def.id] = {
        nutrientId: def.id,
        target: null,
        ul: null,
        ulApplicableToTotalDiet: false,
      };
      continue;
    }
    const target = resolveNutrientReferenceForProfile(def.id, safeAge, sex, 'primary');
    const ul = resolveNutrientReferenceForProfile(def.id, safeAge, sex, 'ul');
    references[def.id] = {
      nutrientId: def.id,
      target,
      ul,
      // CRITICAL: Only compare UL against total dietary intake when intakeScope === 'total_diet'
      ulApplicableToTotalDiet: Boolean(ul && ul.intakeScope === 'total_diet'),
    };
  }

  const waterReference = eligibility.eligible
    ? resolveNutrientReferenceForProfile('total_water', safeAge, sex, 'primary')
    : null;

  return {
    eligible: eligibility.eligible,
    ineligibleReason: eligibility.reason,
    ageSnapshot: safeAge,
    sexSnapshot: sex,
    referenceSetVersion: MICRONUTRIENT_REFERENCE_SET_VERSION,
    references,
    waterReference,
  };
}
