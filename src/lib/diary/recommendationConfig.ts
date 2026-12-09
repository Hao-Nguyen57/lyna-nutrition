export const RECOMMENDATION_CONFIG = {
  maxResults: 5,
  minResults: 3,
  // Trọng số tính điểm phù hợp
  weights: {
    proteinMatch: 0.42,
    carbMatch: 0.25,
    fatMatch: 0.18,
    calorieFit: 0.15,
    favoriteBonus: 8,
    overFatPenalty: 35,
    overCaloriePenalty: 40,
  },
  // Giới hạn khẩu phần hợp lý (gram)
  portionBounds: {
    minGrams: 30,
    maxGramsGeneral: 300,
    maxGramsBeverage: 350,
    maxGramsNuts: 40,
    maxGramsOil: 15,
  },
  // Ngưỡng coi là gần đạt mục tiêu
  tightCalorieThresholdKcal: 80,
};
