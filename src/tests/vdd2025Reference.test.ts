import { describe, expect, it } from 'vitest';
import { DATA_SOURCES_V3, DATA_SOURCE_MAP_V3 } from '../data/sourcesV3';
import { SCIENTIFIC_REFERENCES } from '../data/standards';
import {
  VDD_2025_ADULT_ENERGY_TABLE,
  VDD_2025_ADULT_FIBER_TABLE,
  VDD_2025_ADULT_FOOD_PYRAMID,
  VDD_2025_ADULT_PROTEIN_TABLE,
  VDD_2025_ANTHROPOMETRY_TABLE,
  VDD_2025_DRI_TERMS,
  VDD_2025_ELECTROLYTES_TABLE,
  VDD_2025_MACRO_GUIDELINES,
  VDD_2025_METADATA,
  VDD_2025_MINERALS_TABLE,
  VDD_2025_VITAMINS_TABLE,
  VDD_2025_WATER_FORMULAS,
} from '../data/vdd2025Reference';

describe('VDD 2025 Reference Data Integrity', () => {
  it('registers VDD 2025 full-text book in DATA_SOURCES_V3 and SCIENTIFIC_REFERENCES', () => {
    const bookSource = DATA_SOURCE_MAP_V3['vdd_2025_book'];
    expect(bookSource).toBeDefined();
    expect(bookSource.usageStatus).toBe('reference_fulltext');
    expect(bookSource.publishedYear).toBe('2025');
    expect(DATA_SOURCES_V3.some((s) => s.id === 'vdd_2025_book')).toBe(true);

    const stdRef = SCIENTIFIC_REFERENCES.find((r) => r.id === 'vn-nin-rda-2025');
    expect(stdRef).toBeDefined();
    expect(stdRef?.year).toBe(2025);
  });

  it('contains complete anthropometry (15 age groups) and adult energy tables (5 adult brackets)', () => {
    expect(VDD_2025_METADATA.chiefEditors).toHaveLength(3);
    expect(VDD_2025_DRI_TERMS.map((t) => t.code)).toContain('AMDR');
    expect(VDD_2025_ANTHROPOMETRY_TABLE).toHaveLength(15);
    expect(VDD_2025_ANTHROPOMETRY_TABLE.filter((r) => r.isAdult)).toHaveLength(5);

    expect(VDD_2025_ADULT_ENERGY_TABLE).toHaveLength(5);
    const youngAdult = VDD_2025_ADULT_ENERGY_TABLE[0];
    expect(youngAdult.ageGroup).toBe('18–29 tuổi');
    expect(youngAdult.maleKcalModerate).toBe(2570);
    expect(youngAdult.femaleKcalModerate).toBe(2050);
  });

  it('contains all 5 macro guidelines, adult protein (0.93 g/kg), fiber, 12 minerals, and 14 vitamins', () => {
    expect(VDD_2025_MACRO_GUIDELINES).toHaveLength(5);
    expect(VDD_2025_ADULT_PROTEIN_TABLE).toHaveLength(5);
    expect(VDD_2025_ADULT_PROTEIN_TABLE.every((r) => r.gPerKg === 0.93)).toBe(true);
    expect(VDD_2025_ADULT_FIBER_TABLE).toHaveLength(6);

    expect(VDD_2025_MINERALS_TABLE).toHaveLength(12);
    expect(VDD_2025_VITAMINS_TABLE).toHaveLength(14);

    const calcium = VDD_2025_MINERALS_TABLE.find((m) => m.id === 'calcium');
    expect(calcium?.adult18to29).toEqual({ male: '800', female: '800' });

    const vitaminC = VDD_2025_VITAMINS_TABLE.find((v) => v.id === 'vitamin_c');
    expect(vitaminC?.adult18to29).toEqual({ male: '100', female: '100' });
  });

  it('contains water formulas, 3 electrolytes (Na/K/Cl), and adult food pyramid tiers', () => {
    expect(VDD_2025_WATER_FORMULAS).toHaveLength(7);
    expect(VDD_2025_ELECTROLYTES_TABLE.map((e) => e.id)).toEqual([
      'sodium',
      'potassium',
      'chloride',
    ]);
    expect(VDD_2025_ADULT_FOOD_PYRAMID).toHaveLength(10);
  });
});
