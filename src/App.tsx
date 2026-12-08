import { useState } from 'react';
import { useFoodDiary } from './hooks/useFoodDiary';
import { useNutritionPlan } from './hooks/useNutritionPlan';
import { useUserProfile } from './hooks/useUserProfile';
import { DashboardLayout, NavTabId } from './layouts/DashboardLayout';
import { FoodDiaryPage } from './pages/FoodDiaryPage';
import { HistoryPage } from './pages/HistoryPage';
import { KnowledgePage } from './pages/KnowledgePage';
import { MealDistributionPage } from './pages/MealDistributionPage';
import { NutritionNeedsPage } from './pages/NutritionNeedsPage';
import { OverviewPage } from './pages/OverviewPage';
import { PortionsPage } from './pages/PortionsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SourcesPage } from './pages/SourcesPage';
import {
  buildNutritionSummaryText,
  copySummaryToClipboard,
  triggerPrintPdf,
} from './services/exportService';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const { profile, updateProfile, resetProfile } = useUserProfile();
  const { plan, portions, mealDistribution } = useNutritionPlan(profile);
  const diaryState = useFoodDiary(profile, plan);

  const handleCopySummary = async () => {
    const text = buildNutritionSummaryText(profile, plan, portions, mealDistribution);
    return copySummaryToClipboard(text);
  };

  return (
    <DashboardLayout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onCopySummary={handleCopySummary}
      onPrint={triggerPrintPdf}
      exportDisabled={!plan.safety.isValidInput}
      onReset={resetProfile}
    >
      {activeTab === 'overview' && (
        <OverviewPage
          profile={profile}
          plan={plan}
          portions={portions}
          mealDistribution={mealDistribution}
          todayDiary={diaryState.todayDiary}
          todaySummary={diaryState.todaySummary}
          onChangeGoal={(goal) => updateProfile({ goal, macroOverride: null })}
          onNavigate={(tab) => setActiveTab(tab as NavTabId)}
        />
      )}

      {activeTab === 'diary' && (
        <FoodDiaryPage
          todayStr={diaryState.todayStr}
          selectedDate={diaryState.selectedDate}
          isSelectedDateFuture={diaryState.isSelectedDateFuture}
          diaries={diaryState.diaries}
          activeDiary={diaryState.activeDiary}
          activeRedistribution={diaryState.activeRedistribution}
          activeSummary={diaryState.activeSummary}
          activeInsights={diaryState.activeInsights}
          activeRecommendations={diaryState.activeRecommendations}
          allFoods={diaryState.allFoods}
          customRecipes={diaryState.customRecipes}
          preferences={diaryState.preferences}
          macroDisplayMode={diaryState.appSettings.macroDisplayMode}
          storageWarning={diaryState.storageWarning}
          onSelectDate={diaryState.setSelectedDate}
          onToggleComplete={diaryState.toggleDayComplete}
          onChangeMacroDisplayMode={(macroDisplayMode) =>
            diaryState.setAppSettings((prev) => ({ ...prev, macroDisplayMode }))
          }
          onAddFood={(params) => diaryState.addFoodToMeal(params)}
          onUpdateItemWeight={diaryState.updateItemWeight}
          onRemoveItem={diaryState.removeItem}
          onCopyMealPrevDay={diaryState.copyMealFromPreviousDay}
          onSkipMeal={diaryState.skipMeal}
          onRestoreMeal={diaryState.restoreMeal}
          onCompleteMeal={diaryState.completeMeal}
          onChangeRedistributionMode={diaryState.changeRedistributionMode}
          onAddSnackMeal={diaryState.addSnackMeal}
          onApplyRecommendationToPlan={diaryState.applyRecommendationToPlan}
          onRemovePlannedItem={diaryState.removePlannedItem}
          onConfirmPlannedItem={diaryState.confirmPlannedItem}
          onPreviewSkipMeal={diaryState.previewSkipMeal}
          onToggleFavorite={diaryState.toggleFavoriteFood}
          onSaveCustomFood={diaryState.addCustomFood}
          onSaveRecipe={diaryState.saveRecipe}
          onDeleteRecipe={diaryState.deleteRecipe}
        />
      )}

      {activeTab === 'history' && (
        <HistoryPage
          todayStr={diaryState.todayStr}
          diaries={diaryState.diaries}
          onExportJson={diaryState.exportJsonBackup}
          onExportCsv={diaryState.exportCsvBackup}
          onImportJson={diaryState.importJsonBackup}
          onClearAllDiaries={diaryState.clearAllDiaries}
        />
      )}

      {activeTab === 'profile' && (
        <ProfilePage
          profile={profile}
          plan={plan}
          onUpdate={updateProfile}
          onReset={resetProfile}
        />
      )}

      {activeTab === 'needs' && (
        <NutritionNeedsPage
          profile={profile}
          plan={plan}
          onChangeMacroOverride={(macroOverride) => updateProfile({ macroOverride })}
        />
      )}

      {activeTab === 'portions' && (
        <PortionsPage
          profile={profile}
          portions={portions}
          onUpdateProfile={updateProfile}
        />
      )}

      {activeTab === 'meals' && (
        <MealDistributionPage
          profile={profile}
          mealDistribution={mealDistribution}
          onUpdateProfile={updateProfile}
        />
      )}

      {activeTab === 'knowledge' && <KnowledgePage />}

      {activeTab === 'sources' && <SourcesPage />}
    </DashboardLayout>
  );
}

export default App;
