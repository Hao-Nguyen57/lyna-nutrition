import React, { useState } from 'react';
import { DEFAULT_FOOD_IDS_BY_GROUP, FOOD_GROUPS, VIETNAMESE_FOODS } from '../data/foods';
import { DailyPortionPlan, FoodGroupId } from '../types/food';
import { UserProfile } from '../types/user';
import { FoodPortionTable } from '../components/food/FoodPortionTable';

interface PortionsPageProps {
  profile: UserProfile;
  portions: DailyPortionPlan;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
}

export const PortionsPage: React.FC<PortionsPageProps> = ({
  profile,
  portions,
  onUpdateProfile,
}) => {
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('all');

  const handleSubstitute = (group: FoodGroupId, oldFoodId: string, newFoodId: string) => {
    const currentMap = profile.selectedFoodIdsByGroup ?? DEFAULT_FOOD_IDS_BY_GROUP;
    const currentList = [...(currentMap[group] ?? DEFAULT_FOOD_IDS_BY_GROUP[group] ?? [])];
    const idx = currentList.indexOf(oldFoodId);
    if (idx !== -1) {
      currentList[idx] = newFoodId;
    } else {
      currentList.push(newFoodId);
    }
    onUpdateProfile({
      selectedFoodIdsByGroup: {
        ...currentMap,
        [group]: Array.from(new Set(currentList)),
      },
    });
  };

  const filteredFoods =
    selectedGroupFilter === 'all'
      ? VIETNAMESE_FOODS
      : VIETNAMESE_FOODS.filter((f) => f.group === selectedGroupFilter);

  return (
    <div className="space-y-6">
      <FoodPortionTable
        portions={portions}
        allowSubstitute
        onSubstituteFood={handleSubstitute}
      />

      {/* Food Database Reference Browser */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Thư viện thực phẩm Việt Nam ({VIETNAMESE_FOODS.length} món)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Giá trị tính trên 100 g phần ăn được. Các trường chưa có dữ liệu chất xơ đáng tin cậy được giữ nguyên trạng thái chưa có dữ liệu.
            </p>
          </div>
          <select
            value={selectedGroupFilter}
            onChange={(e) => setSelectedGroupFilter(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
          >
            <option value="all">Tất cả 8 nhóm thực phẩm</option>
            {FOOD_GROUPS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F3F6F5] text-slate-500 font-semibold uppercase tracking-wider">
                <th className="py-2.5 px-3">Thực phẩm</th>
                <th className="py-2.5 px-3">Trạng thái</th>
                <th className="py-2.5 px-3 text-right">Kcal/100g</th>
                <th className="py-2.5 px-3 text-right">Đạm (g)</th>
                <th className="py-2.5 px-3 text-right">Tinh bột (g)</th>
                <th className="py-2.5 px-3 text-right">Béo (g)</th>
                <th className="py-2.5 px-3 text-right">Xơ (g)</th>
                <th className="py-2.5 px-3">Nguồn dữ liệu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFoods.map((food) => (
                <tr key={food.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-medium text-slate-800">{food.name}</td>
                  <td className="py-2.5 px-3 text-slate-500">
                    {food.state === 'raw' ? 'Sống' : food.state === 'cooked' ? 'Chín' : 'Ăn liền'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                    {food.kcalPer100g}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#4D86C5] font-medium">
                    {food.proteinPer100g}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#54A987] font-medium">
                    {food.carbPer100g}
                  </td>
                  <td className="py-2.5 px-3 text-right text-[#DDA649] font-medium">
                    {food.lipidPer100g}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-500">
                    {food.fiberPer100g !== null ? food.fiberPer100g : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-500">{food.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
