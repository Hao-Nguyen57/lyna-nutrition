import { useState } from 'react';
import { SafetyBanner } from './components/common/SafetyBanner';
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

const ALWAYS_ALLOWED_TABS: NavTabId[] = ['profile', 'knowledge', 'sources'];

export function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const { profile, updateProfile, replaceProfile, resetProfile } = useUserProfile();
  const { plan, portions, mealDistribution } = useNutritionPlan(profile);
  const blocked = !plan.safety.isValidInput || plan.safety.requiresMedicalSupervision;
  const diaryState = useFoodDiary(profile, plan, blocked, replaceProfile);

  const handleCopySummary = async () => {
    if (blocked) return false;
    const text = buildNutritionSummaryText(profile, plan, portions, mealDistribution);
    return copySummaryToClipboard(text);
  };

  return (
    <DashboardLayout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      onCopySummary={handleCopySummary}
      onPrint={() => {
        if (!blocked) triggerPrintPdf();
      }}
      exportDisabled={blocked}
      onReset={resetProfile}
    >
      {blocked && !ALWAYS_ALLOWED_TABS.includes(activeTab) && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
          <SafetyBanner safety={plan.safety} />
          <p className="text-sm text-slate-700 leading-relaxed">
            {!plan.safety.isValidInput
              ? 'Hồ sơ hiện tại chưa hợp lệ nên hệ thống tạm khóa hiển thị và xuất kế hoạch dinh dưỡng cá nhân hóa (không sử dụng giá trị thay thế).'
              : 'Hồ sơ thuộc nhóm cần giám sát y khoa hoặc nằm ngoài phạm vi độ tuổi hỗ trợ (19–59 tuổi). Hệ thống tạm khóa kế hoạch dinh dưỡng tự động; vui lòng tham vấn bác sĩ hoặc chuyên gia dinh dưỡng trước khi áp dụng.'}
          </p>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B57] text-white text-xs sm:text-sm font-semibold hover:bg-[#135948]"
            onClick={() => setActiveTab('profile')}
          >
            Cập nhật hồ sơ →
          </button>
        </div>
      )}

      {!blocked && activeTab === 'overview' && (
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

      {!blocked && activeTab === 'diary' && (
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
          onDuplicateItem={diaryState.duplicateItem}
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

      {!blocked && activeTab === 'history' && (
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
          allFoods={diaryState.allFoods}
          preferences={diaryState.preferences}
          onUpdate={updateProfile}
          onReset={resetProfile}
          onToggleDietaryPreference={diaryState.toggleDietaryPreference}
          onToggleExcludedFood={diaryState.toggleExcludedFood}
        />
      )}

      {!blocked && activeTab === 'needs' && (
        <NutritionNeedsPage
          profile={profile}
          plan={plan}
          onChangeMacroOverride={(macroOverride) => updateProfile({ macroOverride })}
        />
      )}

      {!blocked && activeTab === 'portions' && (
        <PortionsPage
          profile={profile}
          portions={portions}
          onUpdateProfile={updateProfile}
        />
      )}

      {!blocked && activeTab === 'meals' && (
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
