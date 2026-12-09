import { FoodCategoryMetaV2 } from '../types/food';

export const FOOD_CATEGORIES_V2: FoodCategoryMetaV2[] = [
  { id: 'grains_starch', label: 'Cơm, bún, phở, bánh mì và tinh bột', shortLabel: 'Tinh bột' },
  { id: 'meat_poultry', label: 'Thịt heo, bò, gà, vịt', shortLabel: 'Thịt gia súc/cầm' },
  { id: 'fish_seafood', label: 'Cá và hải sản', shortLabel: 'Cá & Hải sản' },
  { id: 'eggs', label: 'Trứng', shortLabel: 'Trứng' },
  { id: 'dairy', label: 'Sữa và chế phẩm từ sữa', shortLabel: 'Sữa & Chế phẩm' },
  { id: 'vegetables', label: 'Rau củ', shortLabel: 'Rau củ' },
  { id: 'fruits', label: 'Trái cây', shortLabel: 'Trái cây' },
  { id: 'legumes_nuts', label: 'Đậu và các loại hạt', shortLabel: 'Đậu & Hạt' },
  { id: 'fats_oils', label: 'Dầu mỡ', shortLabel: 'Dầu mỡ' },
  { id: 'seasonings', label: 'Gia vị', shortLabel: 'Gia vị' },
  { id: 'beverages', label: 'Đồ uống', shortLabel: 'Đồ uống' },
  { id: 'vietnamese_dishes', label: 'Món ăn Việt Nam đã chế biến', shortLabel: 'Món Việt' },
  { id: 'packaged_foods', label: 'Thực phẩm đóng gói phổ biến', shortLabel: 'Đóng gói' },
];

export function getCategoryLabelV2(id: string): string {
  return FOOD_CATEGORIES_V2.find((c) => c.id === id)?.shortLabel ?? id;
}
