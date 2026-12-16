import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
} from '../lib/diary/diaryEngine';
import { filterEssentialFattyAcidFoodSources } from '../lib/diary/dietaryFilter';
import { resolveVdd2025Omega6FromTable } from '../data/vdd2025Reference';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import { generateSevenDayMealPlan } from '../lib/planner/mealPlannerEngine';
import {
  buildNasemEssentialFattyAcidTargets,
  buildVdd2025ProfileRecommendations,
  classifyProfileForVdd2025,
  compareDailyIntakeWithVdd2025,
  resolveVdd2025AgeBracket,
} from '../lib/vdd2025/vdd2025Engine';
import { DEFAULT_USER_PROFILE, sanitizeProfileSexCondition } from '../services/storage';
import { DEFAULT_FOOD_PREFERENCES } from '../services/storageV2';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';

function makeProfile(patch: Partial<UserProfile> = {}): UserProfile {
  return {
    ...DEFAULT_USER_PROFILE,
    age: 28,
    biologicalSex: 'male',
    heightCm: 170,
    weightKg: 65,
    targetWeightKg: 65,
    activityLevel: 'moderate',
    goal: 'maintain',
    specialCondition: 'none',
    fluidOrElectrolyteRestriction: false,
    ...patch,
  };
}

describe('VDD 2025 Personalized Recommendation Engine', () => {
  it('resolves all VDD 2025 age brackets from 3 to 75+ accurately', () => {
    expect(resolveVdd2025AgeBracket(3).id).toBe('3_5');
    expect(resolveVdd2025AgeBracket(5).id).toBe('3_5');
    expect(resolveVdd2025AgeBracket(6).id).toBe('6_7');
    expect(resolveVdd2025AgeBracket(7).id).toBe('6_7');
    expect(resolveVdd2025AgeBracket(8).id).toBe('8_9');
    expect(resolveVdd2025AgeBracket(9).id).toBe('8_9');
    expect(resolveVdd2025AgeBracket(10).id).toBe('10_11');
    expect(resolveVdd2025AgeBracket(13).id).toBe('12_14');
    expect(resolveVdd2025AgeBracket(16).id).toBe('15_17');
    expect(resolveVdd2025AgeBracket(25).id).toBe('18_29');
    expect(resolveVdd2025AgeBracket(40).id).toBe('30_49');
    expect(resolveVdd2025AgeBracket(55).id).toBe('50_64');
    expect(resolveVdd2025AgeBracket(68).id).toBe('65_74');
    expect(resolveVdd2025AgeBracket(80).id).toBe('75_plus');
  });

  it('proposes tailored Macro, Energy, Fiber, Water and Micronutrients for healthy adult male vs female', () => {
    const maleRec = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 28, biologicalSex: 'male', weightKg: 65, activityLevel: 'moderate' }),
      2446
    );
    expect(maleRec.classification.ageBracketId).toBe('18_29');
    expect(maleRec.macros.vddReferenceEnergyKcal).toBe(2570);
    expect(maleRec.macros.protein.baseGPerKg).toBe(0.93);
    expect(maleRec.macros.protein.amdrMinPct).toBe(13);
    expect(maleRec.macros.protein.amdrMaxPct).toBe(20);
    expect(maleRec.macros.glucid.amdrMinPct).toBe(50);
    expect(maleRec.macros.glucid.amdrMaxPct).toBe(65);
    expect(maleRec.macros.lipid.amdrMinPct).toBe(20);
    expect(maleRec.macros.lipid.amdrMaxPct).toBe(25);
    expect(
      maleRec.macros.applicableMacroOverride.proteinPercent +
        maleRec.macros.applicableMacroOverride.carbPercent +
        maleRec.macros.applicableMacroOverride.lipidPercent
    ).toBe(100);
    expect(maleRec.macros.fiber.minGrams).toBe(21);
    expect(maleRec.macros.water.mlPerKg).toBe(35);
    expect(maleRec.trackedMicronutrients.vitamin_a.targetValue).toBe(850);
    expect(maleRec.trackedMicronutrients.calcium.targetValue).toBe(800);
    expect(maleRec.trackedMicronutrients.iron.targetValue).toBe(11.9); // SHK 10%
    expect(maleRec.trackedMicronutrients.zinc.targetValue).toBe(10.0); // medium 30%
    expect(maleRec.trackedMicronutrients.potassium.targetValue).toBe(2500);
    expect(maleRec.trackedMicronutrients.potassium.dgValue).toBe(3000);

    // Female 28y with high iron bioavailability (15%) & high zinc absorption (50%)
    const femaleRec = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 28, biologicalSex: 'female', weightKg: 53, activityLevel: 'moderate' }),
      1950,
      { ironBioavailability: '15', zincAbsorption: 'high' }
    );
    expect(femaleRec.macros.vddReferenceEnergyKcal).toBe(2050);
    expect(femaleRec.macros.fiber.minGrams).toBe(18);
    expect(femaleRec.trackedMicronutrients.vitamin_a.targetValue).toBe(650);
    expect(femaleRec.trackedMicronutrients.iron.targetValue).toBe(17.4); // SHK 15%
    expect(femaleRec.trackedMicronutrients.zinc.targetValue).toBe(4.8); // high 50%
    expect(femaleRec.trackedMicronutrients.potassium.targetValue).toBe(2000);
    expect(femaleRec.trackedMicronutrients.potassium.dgValue).toBe(2600);
  });

  it('adjusts Macro and Micronutrient proposals accurately for teens, seniors, pregnancy trimesters, and breastfeeding', () => {
    // Teen male 16y (15–17)
    const teenRec = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 16, biologicalSex: 'male', weightKg: 58, activityLevel: 'moderate' })
    );
    expect(teenRec.macros.vddReferenceEnergyKcal).toBe(2820);
    expect(teenRec.macros.protein.baseGPerKg).toBe(1.05);
    expect(teenRec.macros.lipid.amdrMaxPct).toBe(30);
    expect(teenRec.macros.water.mlPerKg).toBe(40);
    expect(teenRec.trackedMicronutrients.calcium.targetValue).toBe(1000);

    // Senior female 76y (>= 75)
    const seniorRec = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 76, biologicalSex: 'female', weightKg: 52, activityLevel: 'light' })
    );
    expect(seniorRec.macros.vddReferenceEnergyKcal).toBe(1500);
    expect(seniorRec.macros.protein.amdrMinPct).toBe(15);
    expect(seniorRec.macros.water.mlPerKg).toBe(30);
    expect(seniorRec.trackedMicronutrients.calcium.targetValue).toBe(1000);
    expect(seniorRec.trackedMicronutrients.vitamin_d.targetValue).toBe(20);

    // Pregnant 3rd trimester
    const pregQ3 = buildVdd2025ProfileRecommendations(
      makeProfile({
        age: 29,
        biologicalSex: 'female',
        weightKg: 58,
        activityLevel: 'moderate',
        specialCondition: 'pregnant',
        pregnancyTrimester: 3,
      })
    );
    expect(pregQ3.classification.physiologicalGroup).toBe('pregnant');
    expect(pregQ3.macros.maternalEnergyDeltaKcal).toBe(450);
    expect(pregQ3.macros.vddReferenceEnergyKcal).toBe(2050 + 450);
    expect(pregQ3.macros.protein.maternalExtraG).toBe(25);
    expect(pregQ3.trackedMicronutrients.calcium.targetValue).toBe(1200);
    expect(pregQ3.trackedMicronutrients.vitamin_a.targetValue).toBe(650 + 80);
    expect(pregQ3.trackedMicronutrients.vitamin_b9.targetValue).toBe(480);
    expect(pregQ3.trackedMicronutrients.iron.targetValue).toBe(41.1); // 26.1 + 15 at 10%
    expect(pregQ3.trackedMicronutrients.selenium.targetValue).toBe(30);

    // Breastfeeding
    const lact = buildVdd2025ProfileRecommendations(
      makeProfile({
        age: 30,
        biologicalSex: 'female',
        weightKg: 55,
        activityLevel: 'moderate',
        specialCondition: 'breastfeeding',
      })
    );
    expect(lact.macros.maternalEnergyDeltaKcal).toBe(500);
    expect(lact.macros.protein.maternalExtraG).toBe(20);
    expect(lact.trackedMicronutrients.calcium.targetValue).toBe(1300);
    expect(lact.trackedMicronutrients.vitamin_a.targetValue).toBe(650 + 450);
    expect(lact.trackedMicronutrients.vitamin_c.targetValue).toBe(145);
    expect(lact.trackedMicronutrients.iodine.targetValue).toBe(250);
  });

  it('compares meal-logged micronutrient intake against VDD 2025 with per-meal contributions and strict UL scope', () => {
    const profile = makeProfile({ age: 28, biologicalSex: 'female', weightKg: 54 });
    const plan = computeNutritionPlan(profile);
    const milk = getFoodV2ById('sua-tuoi-khong-duong')!; // verified USDA
    const guava = getFoodV2ById('oi-xanh')!; // high Vitamin C, verified USDA

    let diary = createDailyDiary('2026-12-15', profile, plan);
    diary = addMealItemToDiary(
      diary,
      'breakfast',
      createMealItemFromFood({
        food: milk,
        weightG: 200,
        quantity: 200,
        portionId: null,
        entryMethod: 'search',
      })
    );
    diary = addMealItemToDiary(
      diary,
      'lunch',
      createMealItemFromFood({
        food: guava,
        weightG: 100,
        quantity: 100,
        portionId: null,
        entryMethod: 'search',
      })
    );
    diary.isComplete = true;

    const baseSummary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
    const cmp = compareDailyIntakeWithVdd2025(diary, baseSummary, profile, FOOD_DATABASE_V2);

    // Vitamin C: 100g guava has > 200 mg Vit C -> exceeds VDD 2025 RDA 100 mg!
    const vitC = cmp.items.find((i) => i.nutrientId === 'vitamin_c')!;
    expect(vitC.vddTarget.targetValue).toBe(100);
    expect(vitC.status).toBe('meets_reference_logged');
    expect(vitC.percentOfVdd).toBeGreaterThanOrEqual(100);
    expect(vitC.mealContributions.some((m) => m.mealType === 'lunch')).toBe(true);

    // Calcium: milk (226 mg) + guava (~18 mg) < 800 mg VDD 2025 RDA -> below_rda_logged with both meals listed
    const ca = cmp.items.find((i) => i.nutrientId === 'calcium')!;
    expect(ca.vddTarget.targetValue).toBe(800);
    expect(ca.status).toBe('below_rda_logged');
    expect(ca.deltaToTarget).toBeLessThan(0);
    expect(ca.mealContributions).toHaveLength(2);
    const sumMealCa = ca.mealContributions.reduce((s, m) => s + m.amount, 0);
    expect(sumMealCa).toBeCloseTo(ca.totalKnown!, 2);

    // Supplement-only UL (Magnesium 350 mg) must NOT trigger above_ul_logged from food; Sodium > 2000 mg MUST trigger limit!
    const customFood: Food = {
      id: 'test-vdd-sodium-mg',
      name: 'Món test VDD',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 200,
        proteinG: 10,
        carbohydrateG: 20,
        fatG: 5,
        fiberG: 2,
        totalSugarG: 1,
        sodiumMg: 2300,
      },
      portions: [],
      source: 'test',
      dataVersion: 'test',
      verificationStatus: 'user_custom',
      isCustom: true,
      customMicronutrientsPer100g: {
        sodium: 2300,
        magnesium: 450,
      },
    };
    let d2 = createDailyDiary('2026-12-15', profile, plan);
    d2 = addMealItemToDiary(
      d2,
      'dinner',
      createMealItemFromFood({
        food: customFood,
        weightG: 100,
        quantity: 100,
        portionId: null,
        entryMethod: 'manual',
      })
    );
    d2.isComplete = true;
    const base2 = summarizeDailyMicronutrients(d2, [...FOOD_DATABASE_V2, customFood]);
    const cmp2 = compareDailyIntakeWithVdd2025(d2, base2, profile, [...FOOD_DATABASE_V2, customFood]);
    expect(cmp2.items.find((i) => i.nutrientId === 'sodium')?.status).toBe('above_guideline_limit');
    expect(cmp2.items.find((i) => i.nutrientId === 'magnesium')?.status).toBe(
      'meets_reference_logged'
    );
  });

  it('supports children from 3 to 9 years old with VDD 2025 tables, Holliday-Segar water, child UL/DG limits, and safe input bounds', () => {
    // 3–5 years old (5y male, 17 kg, 105 cm)
    const child5Profile = makeProfile({
      age: 5,
      biologicalSex: 'male',
      heightCm: 105,
      weightKg: 17,
      targetWeightKg: 17,
      activityLevel: 'moderate',
    });
    const child5Plan = computeNutritionPlan(child5Profile);
    expect(child5Plan.safety.isValidInput).toBe(true);
    expect(child5Plan.safety.isAdultTargetAge).toBe(false);
    expect(child5Plan.safety.requiresMedicalSupervision).toBe(true);
    expect(child5Plan.safety.blockWeightChangeGoal).toBe(true);

    const rec5 = buildVdd2025ProfileRecommendations(child5Profile);
    expect(rec5.classification.ageBracketId).toBe('3_5');
    expect(rec5.macros.vddReferenceEnergyKcal).toBe(1300);
    expect(rec5.macros.protein.baseGPerKg).toBe(1.51);
    expect(rec5.macros.lipid.amdrMinPct).toBe(25);
    expect(rec5.macros.lipid.amdrMaxPct).toBe(35);
    expect(rec5.macros.glucid.amdrMinPct).toBe(45);
    expect(rec5.macros.fiber.minGrams).toBe(8);
    // Holliday-Segar 11–20 kg: 1000 + 50*(17-10) = 1350 mL
    expect(rec5.macros.water.recommendedMl).toBe(1350);
    expect(rec5.trackedMicronutrients.vitamin_d.ulValue).toBe(75);
    expect(rec5.trackedMicronutrients.vitamin_b5.targetValue).toBe(3); // 4–6y = 3 mg
    expect(rec5.trackedMicronutrients.calcium.targetValue).toBe(600);
    expect(rec5.trackedMicronutrients.iron.targetValue).toBe(5.5);
    expect(rec5.trackedMicronutrients.sodium.targetValue).toBe(1400);
    expect(rec5.trackedMicronutrients.magnesium.ulValue).toBe(85); // 5 mg/kg * 17 kg
    expect(rec5.additionalMicronutrients.find((n) => n.id === 'choline')?.targetValue).toBe(250);
    expect(rec5.additionalMicronutrients.find((n) => n.id === 'fluoride')?.ulValue).toBe(2.2);
    expect(rec5.additionalMicronutrients.find((n) => n.id === 'chloride')?.targetValue).toBe(1600);

    // Age 3 boundary: valid input, Vit B5 = 2 mg (1–3y), Holliday-Segar <= 10 kg = 100 mL/kg
    const child3Profile = makeProfile({
      age: 3,
      biologicalSex: 'female',
      heightCm: 92,
      weightKg: 10,
      targetWeightKg: 10,
    });
    expect(computeNutritionPlan(child3Profile).safety.isValidInput).toBe(true);
    const rec3 = buildVdd2025ProfileRecommendations(child3Profile);
    expect(rec3.macros.vddReferenceEnergyKcal).toBe(1230);
    expect(rec3.macros.water.recommendedMl).toBe(1000);
    expect(rec3.trackedMicronutrients.vitamin_b5.targetValue).toBe(2);

    // Age 2 must remain rejected
    const toddler2Plan = computeNutritionPlan(
      makeProfile({ age: 2, heightCm: 88, weightKg: 12, targetWeightKg: 12 })
    );
    expect(toddler2Plan.safety.isValidInput).toBe(false);

    // 6–7 years old (7y female, 22 kg, moderate)
    const rec7 = buildVdd2025ProfileRecommendations(
      makeProfile({
        age: 7,
        biologicalSex: 'female',
        heightCm: 120,
        weightKg: 22,
        targetWeightKg: 22,
        activityLevel: 'moderate',
      })
    );
    expect(rec7.classification.ageBracketId).toBe('6_7');
    expect(rec7.macros.vddReferenceEnergyKcal).toBe(1460);
    expect(rec7.macros.water.recommendedMl).toBe(1550); // round50(1500 + 20*(22-20)) = 1550
    expect(rec7.trackedMicronutrients.vitamin_d.ulValue).toBe(75);
    expect(rec7.trackedMicronutrients.vitamin_b5.targetValue).toBe(4);
    expect(rec7.trackedMicronutrients.sodium.targetValue).toBe(1800);

    // 8–9 years old (9y male, 28 kg, moderate)
    const rec9 = buildVdd2025ProfileRecommendations(
      makeProfile({
        age: 9,
        biologicalSex: 'male',
        heightCm: 133,
        weightKg: 28,
        targetWeightKg: 28,
        activityLevel: 'moderate',
      })
    );
    expect(rec9.classification.ageBracketId).toBe('8_9');
    expect(rec9.macros.vddReferenceEnergyKcal).toBe(1820);
    expect(rec9.trackedMicronutrients.vitamin_d.ulValue).toBe(100);
    expect(rec9.trackedMicronutrients.sodium.targetValue).toBe(2000);
    expect(rec9.trackedMicronutrients.calcium.targetValue).toBe(700);
    expect(rec9.additionalMicronutrients.find((n) => n.id === 'chloride')?.targetValue).toBe(2300);

    // Sodium intake 1550 mg exceeds 3–5y limit (1400 mg) with dynamic label
    const childSaltyFood: Food = {
      id: 'test-child-sodium',
      name: 'Món mặn test trẻ em',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 180,
        proteinG: 8,
        carbohydrateG: 20,
        fatG: 6,
        fiberG: 1,
        totalSugarG: 1,
        sodiumMg: 1550,
      },
      portions: [],
      source: 'test',
      dataVersion: 'test',
      verificationStatus: 'user_custom',
      isCustom: true,
      customMicronutrientsPer100g: { sodium: 1550 },
    };
    let childDiary = createDailyDiary('2026-12-15', child5Profile, child5Plan);
    childDiary = addMealItemToDiary(
      childDiary,
      'lunch',
      createMealItemFromFood({
        food: childSaltyFood,
        weightG: 100,
        quantity: 100,
        portionId: null,
        entryMethod: 'manual',
      })
    );
    childDiary.isComplete = true;
    const childBase = summarizeDailyMicronutrients(childDiary, [
      ...FOOD_DATABASE_V2,
      childSaltyFood,
    ]);
    const childCmp = compareDailyIntakeWithVdd2025(childDiary, childBase, child5Profile, [
      ...FOOD_DATABASE_V2,
      childSaltyFood,
    ]);
    const childNa = childCmp.items.find((i) => i.nutrientId === 'sodium')!;
    expect(childNa.status).toBe('above_guideline_limit');
    expect(childNa.statusLabel).toContain('1.400');
  });

  it('allows full feature access (including meal planner) with warnings for healthy ages outside 18-59, and restricts pregnant/breastfeeding to female sex only', () => {
    // 18y is treated as adult target age (18-59)
    const adult18Plan = computeNutritionPlan(makeProfile({ age: 18 }));
    expect(adult18Plan.safety.isValidInput).toBe(true);
    expect(adult18Plan.safety.isAdultTargetAge).toBe(true);
    expect(adult18Plan.safety.requiresMedicalSupervision).toBe(false);

    // 76y healthy male: valid input, warning shown, meal planner still allowed
    const senior76 = makeProfile({
      age: 76,
      biologicalSex: 'male',
      heightCm: 162,
      weightKg: 60,
      targetWeightKg: 60,
      specialCondition: 'none',
    });
    const seniorPlan = computeNutritionPlan(senior76);
    expect(seniorPlan.safety.isValidInput).toBe(true);
    expect(seniorPlan.safety.isAdultTargetAge).toBe(false);
    expect(seniorPlan.safety.warnings.length).toBeGreaterThan(0);

    const seniorMealPlan = generateSevenDayMealPlan({
      profile: senior76,
      planSummary: seniorPlan,
      startDate: '2026-12-15',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(seniorMealPlan.ok).toBe(true);
    expect(seniorMealPlan.mealPlan?.days).toHaveLength(7);

    // Sanitizer clears pregnant/breastfeeding when biologicalSex is male
    const sanitizedMalePreg = sanitizeProfileSexCondition(
      makeProfile({
        biologicalSex: 'male',
        specialCondition: 'pregnant',
        pregnancyTrimester: 2,
      })
    );
    expect(sanitizedMalePreg.specialCondition).toBe('none');
    expect(sanitizedMalePreg.pregnancyTrimester).toBeUndefined();

    const sanitizedMaleLact = sanitizeProfileSexCondition(
      makeProfile({
        biologicalSex: 'male',
        specialCondition: 'breastfeeding',
      })
    );
    expect(sanitizedMaleLact.specialCondition).toBe('none');

    // Direct engine / safety defense: male + pregnant is rejected by safety rules and never classified as pregnant
    const rawMalePreg = makeProfile({
      biologicalSex: 'male',
      specialCondition: 'pregnant',
      pregnancyTrimester: 3,
    });
    expect(computeNutritionPlan(rawMalePreg).safety.isValidInput).toBe(false);
    expect(classifyProfileForVdd2025(rawMalePreg).physiologicalGroup).toBe('general');

    // Female + pregnant remains valid and classified accurately
    const femalePreg = sanitizeProfileSexCondition(
      makeProfile({
        biologicalSex: 'female',
        specialCondition: 'pregnant',
        pregnancyTrimester: 3,
      })
    );
    expect(femalePreg.specialCondition).toBe('pregnant');
    expect(femalePreg.pregnancyTrimester).toBe(3);
    expect(computeNutritionPlan(femalePreg).safety.isValidInput).toBe(true);
    expect(classifyProfileForVdd2025(femalePreg).physiologicalGroup).toBe('pregnant');
  });

  it('resolves VDD 2025 essential fatty acids (DHA+EPA, Omega-3, Omega-6) accurately across age, sex, maternal status, and NASEM fallback mode', () => {
    // 1. Adult male 28y (18–29): DHA+EPA = 250 mg, Omega-3 = 2.0 g, Omega-6 = 2.0 g (all VDD 2025)
    const male28 = makeProfile({ age: 28, biologicalSex: 'male' });
    const recMale28 = buildVdd2025ProfileRecommendations(male28);
    expect(recMale28.essentialFattyAcids).toHaveLength(3);
    const dhaM28 = recMale28.essentialFattyAcids.find((x) => x.id === 'dha_epa')!;
    const o3M28 = recMale28.essentialFattyAcids.find((x) => x.id === 'omega_3')!;
    const o6M28 = recMale28.essentialFattyAcids.find((x) => x.id === 'omega_6')!;
    expect(dhaM28.targetValue).toBe(250);
    expect(dhaM28.targetDisplay).toBe('250 mg/ngày');
    expect(dhaM28.isFallbackSource).toBe(false);
    expect(o3M28.targetValue).toBe(2.0);
    expect(o3M28.targetDisplay).toBe('2,0 g/ngày');
    expect(o6M28.targetValue).toBe(2.0);
    expect(o6M28.targetDisplay).toBe('2,0 g/ngày');
    expect(recMale28.macros.lipid.epaDhaDisplay).toBe('250 mg/ngày');

    // 2. Adult female 35y (30–49) & male 55y (50–64): Bảng 9 Omega-3 = 1.6 g (F 30-49) and 2.4 g (M 50-64)
    const recFemale35 = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 35, biologicalSex: 'female' })
    );
    expect(recFemale35.essentialFattyAcids.find((x) => x.id === 'omega_3')?.targetValue).toBe(1.6);
    const recMale55 = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 55, biologicalSex: 'male' })
    );
    expect(recMale55.essentialFattyAcids.find((x) => x.id === 'omega_3')?.targetValue).toBe(2.4);

    // 3. Children age bands from Mục 3.5.3 (tr. 33–34) & Bảng 9–10 + boundary 3 -> 4 tuổi
    const recChild3 = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 3, biologicalSex: 'female', heightCm: 95, weightKg: 14, targetWeightKg: 14 })
    );
    expect(recChild3.essentialFattyAcids.find((x) => x.id === 'dha_epa')?.targetDisplay).toBe('100–150 mg/ngày');
    expect(recChild3.essentialFattyAcids.find((x) => x.id === 'omega_3')?.targetValue).toBe(1.1);
    // Bảng 10 và Phụ lục 3.3 của bản 258 trang ghi nhóm 1–3 tuổi: 3,0 g/ngày.
    const o6Child3 = recChild3.essentialFattyAcids.find((x) => x.id === 'omega_6')!;
    expect(o6Child3.targetValue).toBe(3);
    expect(o6Child3.targetDisplay).toBe('3,0 g/ngày');
    expect(o6Child3.sourceScope).toBe('1–3 tuổi');
    expect(o6Child3.sourceLabel).toContain('bản PDF 258 trang');
    expect(o6Child3.tableRef).toContain('Bảng 10 (tr. 41) và Phụ lục 3.3 (tr. 188)');
    expect(recChild3.macros.lipid.omega6G).toBe(3);
    expect(recChild3.macros.lipid.omega6Display).toBe(o6Child3.targetDisplay);
    expect(resolveVdd2025Omega6FromTable(3, 'general').valueG).toBe(3);

    // Boundary 3 -> 4 tuổi: age 4 resolves directly to 4–17y (2.0 g/ngày)
    const recChild4 = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 4, biologicalSex: 'male', heightCm: 103, weightKg: 17, targetWeightKg: 17 })
    );
    const o6Child4 = recChild4.essentialFattyAcids.find((x) => x.id === 'omega_6')!;
    expect(recChild4.essentialFattyAcids.find((x) => x.id === 'dha_epa')?.targetDisplay).toBe('150–200 mg/ngày');
    expect(recChild4.essentialFattyAcids.find((x) => x.id === 'omega_3')?.targetValue).toBe(1.3);
    expect(o6Child4.targetValue).toBe(2.0);
    expect(o6Child4.targetDisplay).toBe('2,0 g/ngày');
    expect(o6Child4.sourceScope).toBe('4–17 tuổi');
    expect(recChild4.macros.lipid.omega6G).toBe(2.0);
    expect(resolveVdd2025Omega6FromTable(4, 'general').valueG).toBe(2.0);

    const recChild8 = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 8, biologicalSex: 'male', heightCm: 130, weightKg: 27, targetWeightKg: 27 })
    );
    expect(recChild8.essentialFattyAcids.find((x) => x.id === 'dha_epa')?.targetDisplay).toBe('200–250 mg/ngày');
    expect(recChild8.essentialFattyAcids.find((x) => x.id === 'omega_3')?.targetValue).toBe(1.7);

    // 4. Adolescent 15y: Omega-3 = 2.3 g (Bảng 9), DHA+EPA uses explicit EFSA/FAO-WHO fallback 250 mg/ngày
    const recTeen15 = buildVdd2025ProfileRecommendations(
      makeProfile({ age: 15, biologicalSex: 'male', heightCm: 168, weightKg: 56, targetWeightKg: 56 })
    );
    const dhaTeen = recTeen15.essentialFattyAcids.find((x) => x.id === 'dha_epa')!;
    expect(dhaTeen.targetValue).toBe(250);
    expect(dhaTeen.isFallbackSource).toBe(true);
    expect(recTeen15.essentialFattyAcids.find((x) => x.id === 'omega_3')?.targetValue).toBe(2.3);

    // 5. Pregnant & Breastfeeding females: Omega-3 = 1.8 g (Bảng 9), Omega-6 = 2.0 g (Bảng 10), DHA+EPA = >= 300 mg (>= 200 mg DHA) FAO/WHO 2010 fallback
    const pregProfile = makeProfile({
      age: 29,
      biologicalSex: 'female',
      specialCondition: 'pregnant',
      pregnancyTrimester: 2,
    });
    const recPreg = buildVdd2025ProfileRecommendations(pregProfile);
    const dhaPreg = recPreg.essentialFattyAcids.find((x) => x.id === 'dha_epa')!;
    expect(dhaPreg.targetValue).toBe(300);
    expect(dhaPreg.targetDisplay).toContain('300 mg');
    expect(dhaPreg.targetDisplay).toContain('200 mg DHA');
    expect(dhaPreg.isFallbackSource).toBe(true);
    expect(recPreg.essentialFattyAcids.find((x) => x.id === 'omega_3')?.targetValue).toBe(1.8);
    expect(recPreg.essentialFattyAcids.find((x) => x.id === 'omega_6')?.targetValue).toBe(2.0);

    // 6. compareDailyIntakeWithVdd2025 includes synchronized essentialFattyAcids
    const planM28 = computeNutritionPlan(male28);
    const diaryM28 = createDailyDiary('2026-12-16', male28, planM28);
    const baseSum = summarizeDailyMicronutrients(diaryM28, FOOD_DATABASE_V2);
    const cmpM28 = compareDailyIntakeWithVdd2025(diaryM28, baseSum, male28, FOOD_DATABASE_V2);
    expect(cmpM28.essentialFattyAcids).toHaveLength(3);
    expect(cmpM28.essentialFattyAcids.find((x) => x.id === 'omega_3')?.targetValue).toBe(2.0);

    // 7. NASEM mode explicitly labels Omega-3 (ALA) and provides ALA/LA AI & FAO/WHO EPA+DHA
    const nasemM28 = buildNasemEssentialFattyAcidTargets(male28);
    expect(nasemM28).toHaveLength(3);
    expect(nasemM28.find((x) => x.id === 'omega_3')?.labelVi).toBe('Omega-3 (ALA)');
    expect(nasemM28.find((x) => x.id === 'omega_3')?.targetValue).toBe(1.6);
    expect(nasemM28.find((x) => x.id === 'omega_6')?.targetValue).toBe(17);

    // 8. Allergy filtering & split compound labels on essential fatty acid food sources
    // Zero compound labels like "Hạt lanh / hạt chia" or "Cá hồi & cá trích"
    for (const efa of recMale28.essentialFattyAcids) {
      for (const fs of efa.foodSources) {
        expect(fs.label).not.toContain('Hạt lanh / hạt chia');
        expect(fs.label).not.toContain('&');
      }
    }

    // Seafood allergy only: removes fish/seafood, keeps nuts & oils
    const seafoodOnlyPrefs = { excludedFoodIds: [], dietaryPreferences: ['seafood_free'] };
    const o3SeafoodFiltered = filterEssentialFattyAcidFoodSources(o3M28.foodSources, seafoodOnlyPrefs);
    expect(o3SeafoodFiltered.allowed.some((s) => s.label.includes('Cá'))).toBe(false);
    expect(o3SeafoodFiltered.allowed.some((s) => s.label === 'Quả óc chó')).toBe(true);
    expect(o3SeafoodFiltered.allowed.some((s) => s.label === 'Hạt lanh')).toBe(true);
    expect(o3SeafoodFiltered.allowed.some((s) => s.label === 'Hạt chia')).toBe(true);

    // Nut allergy only: removes nuts/seeds, keeps fish & safe vegetable oils
    const nutOnlyPrefs = { excludedFoodIds: [], dietaryPreferences: ['nut_free'] };
    const o3NutFiltered = filterEssentialFattyAcidFoodSources(o3M28.foodSources, nutOnlyPrefs);
    expect(o3NutFiltered.allowed.some((s) => s.label === 'Quả óc chó')).toBe(false);
    expect(o3NutFiltered.allowed.some((s) => s.label === 'Hạt lanh')).toBe(false);
    expect(o3NutFiltered.allowed.some((s) => s.label === 'Hạt chia')).toBe(false);
    expect(o3NutFiltered.allowed.some((s) => s.label === 'Cá hồi')).toBe(true);

    // Both seafood + nut allergies: removes ALL fish and ALL nuts/seeds while keeping targets intact
    const bothPrefs = { excludedFoodIds: [], dietaryPreferences: ['seafood_free', 'nut_free'] };
    const dhaBoth = filterEssentialFattyAcidFoodSources(dhaM28.foodSources, bothPrefs);
    const o3Both = filterEssentialFattyAcidFoodSources(o3M28.foodSources, bothPrefs);
    const o6Both = filterEssentialFattyAcidFoodSources(o6M28.foodSources, bothPrefs);
    expect(dhaBoth.allowed.some((s) => s.label.includes('Cá'))).toBe(false);
    expect(dhaBoth.allowed.some((s) => s.label.includes('vi tảo'))).toBe(true);
    expect(o3Both.allowed.some((s) => s.isSeafood || s.isNutOrSeed)).toBe(false);
    expect(o3Both.allowed.some((s) => s.label === 'Dầu hạt cải')).toBe(true);
    expect(o6Both.allowed.some((s) => s.isNutOrSeed)).toBe(false);
    expect(o6Both.allowed.some((s) => s.label === 'Dầu đậu nành')).toBe(true);
  });
});
