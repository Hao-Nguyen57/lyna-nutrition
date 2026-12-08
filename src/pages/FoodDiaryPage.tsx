import React, { useState } from 'react';
import { AlertTriangle, Plus } from 'lucide-react';
import { shiftDateString } from '../lib/diary/dateUtils';
import { DailyDiarySummary } from '../lib/diary/diaryEngine';
import { RecommendationOutput } from '../lib/diary/recommendationEngine';
import {
  CustomRecipe,
  DailyDiary,
  DailyInsightItem,
  EntryMethod,
  MealTypeId,
  UserFoodPreferences,
} from '../types/diary';
import { Food } from '../types/food';
import { CalorieProgressRing } from '../components/diary/CalorieProgressRing';
import { DailyNutritionInsight } from '../components/diary/DailyNutritionInsight';
import { DateNavigator } from '../components/diary/DateNavigator';
import { FoodRecommendationCard } from '../components/diary/FoodRecommendationCard';
import { FoodSearchDialog } from '../components/diary/FoodSearchDialog';
import { MacroProgressCard } from '../components/diary/MacroProgressCard';
import { MealDiaryCard } from '../components/diary/MealDiaryCard';

interface FoodDiaryPageProps {
  todayStr: string;
  selectedDate: string;
  isSelectedDateFuture: boolean;
  diaries: Record<string, DailyDiary>;
  activeDiary: DailyDiary;
  activeSummary: DailyDiarySummary;
  activeInsights: DailyInsightItem[];
  activeRecommendations: RecommendationOutput;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences: UserFoodPreferences;
  macroDisplayMode: 'grams' | 'kcal' | 'percent';
  storageWarning: string | null;
  onSelectDate: (date: string) => void;
  onToggleComplete: () => void;
  onChangeMacroDisplayMode: (mode: 'grams' | 'kcal' | 'percent') => void;
  onAddFood: (params: {
    mealType: MealTypeId;
    food: Food;
    weightG: number;
    quantity: number;
    portionId: string | null;
    portionLabel?: string;
    entryMethod: EntryMethod;
  }) => void;
  onUpdateItemWeight: (
    mealType: MealTypeId,
    itemId: string,
    newWeightG: number,
    foodId: string
  ) => void;
  onRemoveItem: (mealType: MealTypeId, itemId: string) => void;
  onCopyMealPrevDay: (mealType: MealTypeId) => boolean;
  onToggleFavorite: (foodId: string) => void;
  onSaveCustomFood: (food: Food) => void;
  onSaveRecipe: (recipe: CustomRecipe) => void;
  onDeleteRecipe: (recipeId: string) => void;
}

export const FoodDiaryPage: React.FC<FoodDiaryPageProps> = ({
  todayStr,
  selectedDate,
  isSelectedDateFuture,
  diaries,
  activeDiary,
  activeSummary,
  activeInsights,
  activeRecommendations,
  allFoods,
  customRecipes,
  preferences,
  macroDisplayMode,
  storageWarning,
  onSelectDate,
  onToggleComplete,
  onChangeMacroDisplayMode,
  onAddFood,
  onUpdateItemWeight,
  onRemoveItem,
  onCopyMealPrevDay,
  onToggleFavorite,
  onSaveCustomFood,
  onSaveRecipe,
  onDeleteRecipe,
}) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [targetMeal, setTargetMeal] = useState<MealTypeId>('breakfast');

  const prevDateStr = shiftDateString(selectedDate, -1);
  const prevDiary = diaries[prevDateStr];

  const handleOpenAdd = (mealType: MealTypeId) => {
    if (isSelectedDateFuture) return;
    setTargetMeal(mealType);
    setDialogOpen(true);
  };

  const handleConfirmRecommendation = (params: {
    mealType: MealTypeId;
    foodId: string;
    weightG: number;
  }) => {
    const food = allFoods.find((f) => f.id === params.foodId);
    if (!food) return;
    onAddFood({
      mealType: params.mealType,
      food,
      weightG: params.weightG,
      quantity: params.weightG,
      portionId: null,
      entryMethod: 'recommendation',
    });
  };

  const target = activeDiary.nutritionTargetSnapshot;

  return (
    <div className="space-y-6">
      {storageWarning && (
        <div className="rounded-2xl border border-[#C76C58]/40 bg-[#C76C58]/10 p-4 flex items-center gap-2.5 text-xs text-[#9a4635]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{storageWarning}</span>
        </div>
      )}

      <DateNavigator
        selectedDate={selectedDate}
        todayStr={todayStr}
        isComplete={activeDiary.isComplete}
        isFuture={isSelectedDateFuture}
        onSelectDate={onSelectDate}
        onToggleComplete={onToggleComplete}
      />

      {isSelectedDateFuture && (
        <div className="rounded-2xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 p-4 text-xs sm:text-sm text-[#8c5d12]">
          Không hỗ trợ nhập món ăn thực tế cho ngày tương lai. Vui lòng chọn ngày hôm nay hoặc các ngày trước đó.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left column: Calorie Ring, Macro Progress, Insights */}
        <div className="lg:col-span-5 space-y-4">
          <CalorieProgressRing
            targetKcal={target.targetEnergy}
            consumedKcal={activeSummary.consumed.energyKcal}
            tdeeKcal={target.tdee}
            remainingKcal={activeSummary.remainingKcal}
            completionPct={activeSummary.energyCompletionPct}
            status={activeSummary.status}
            statusLabel={activeSummary.statusLabel}
          />

          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-700">Tiến độ Macro</span>
            <div className="inline-flex rounded-xl bg-white border border-slate-200 p-0.5 text-[11px]">
              {(
                [
                  { id: 'grams', label: 'Gram' },
                  { id: 'kcal', label: 'Kcal' },
                  { id: 'percent', label: '%' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeMacroDisplayMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-medium ${
                    macroDisplayMode === m.id
                      ? 'bg-[#176B57] text-white'
                      : 'text-slate-600'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <MacroProgressCard
              title="Protein (Chất đạm)"
              color="#4D86C5"
              targetG={target.proteinTarget}
              consumedG={activeSummary.consumed.proteinG}
              kcalPerGram={4}
              displayMode={macroDisplayMode}
              totalTargetKcal={target.targetEnergy}
            />
            <MacroProgressCard
              title="Carbohydrate (Tinh bột)"
              color="#54A987"
              targetG={target.carbohydrateTarget}
              consumedG={activeSummary.consumed.carbohydrateG}
              kcalPerGram={4}
              displayMode={macroDisplayMode}
              totalTargetKcal={target.targetEnergy}
            />
            <MacroProgressCard
              title="Lipid (Chất béo)"
              color="#DDA649"
              targetG={target.fatTarget}
              consumedG={activeSummary.consumed.fatG}
              kcalPerGram={9}
              displayMode={macroDisplayMode}
              totalTargetKcal={target.targetEnergy}
            />
          </div>

          <DailyNutritionInsight insights={activeInsights} />
        </div>

        {/* Right column: Meals */}
        <div className="lg:col-span-7 space-y-4">
          {activeDiary.meals.map((meal) => {
            const hasPrevItems = Boolean(
              prevDiary?.meals.find((m) => m.mealType === meal.mealType)?.items.length
            );
            return (
              <MealDiaryCard
                key={meal.mealType}
                meal={meal}
                isLocked={isSelectedDateFuture || activeDiary.isComplete}
                canCopyPrevDay={hasPrevItems}
                onAddFood={handleOpenAdd}
                onUpdateWeight={onUpdateItemWeight}
                onRemoveItem={onRemoveItem}
                onCopyPrevDay={onCopyMealPrevDay}
              />
            );
          })}
        </div>
      </div>

      {/* Smart Food Recommendation */}
      <FoodRecommendationCard
        output={activeRecommendations}
        meals={activeDiary.meals}
        isLocked={isSelectedDateFuture || activeDiary.isComplete}
        onConfirmAdd={handleConfirmRecommendation}
      />

      {/* Mobile Floating Quick-Add Button */}
      {!isSelectedDateFuture && !activeDiary.isComplete && (
        <button
          type="button"
          onClick={() => {
            const nextEmpty =
              activeDiary.meals.find((m) => m.items.length === 0)?.mealType ?? 'breakfast';
            handleOpenAdd(nextEmpty);
          }}
          className="lg:hidden fixed right-4 bottom-20 z-20 inline-flex items-center gap-1.5 px-4 py-3 rounded-full bg-[#176B57] text-white text-xs font-semibold shadow-md"
        >
          <Plus className="w-4 h-4" />
          Thêm món
        </button>
      )}

      <FoodSearchDialog
        isOpen={dialogOpen}
        targetMealType={targetMeal}
        allFoods={allFoods}
        customRecipes={customRecipes}
        favoriteFoodIds={preferences.favoriteFoodIds}
        recentFoodIds={preferences.recentFoodIds}
        onClose={() => setDialogOpen(false)}
        onToggleFavorite={onToggleFavorite}
        onAddFood={onAddFood}
        onSaveCustomFood={onSaveCustomFood}
        onSaveRecipe={onSaveRecipe}
        onDeleteRecipe={onDeleteRecipe}
      />
    </div>
  );
};
