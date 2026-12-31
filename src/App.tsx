import { useEffect, useRef, useState } from 'react';
import { CloudUpload, Loader2, UserPlus, Users } from 'lucide-react';
import { AccountSettingsModal } from './components/auth/AccountSettingsModal';
import { AuthModal } from './components/auth/AuthModal';
import { SafetyBanner } from './components/common/SafetyBanner';
import { OverviewPdfPreviewModal } from './components/dashboard/OverviewPdfPreviewModal';
import {
  AccountHeaderControls,
  ActiveCustomerContextBanner,
} from './components/layout/AccountHeaderControls';
import { LocalMigrationModal } from './components/migration/LocalMigrationModal';
import { MacroAdjustModal } from './components/nutrition/MacroAdjustModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import {
  CustomerWorkspaceProvider,
  useCustomerWorkspace,
} from './contexts/CustomerWorkspaceContext';
import { FOOD_DATABASE_V2 } from './data/foodsV2';
import { useFoodDiary } from './hooks/useFoodDiary';
import { useNutritionPlan } from './hooks/useNutritionPlan';
import { useUserProfile } from './hooks/useUserProfile';
import { DashboardLayout, NavTabId } from './layouts/DashboardLayout';
import { CustomersPage } from './pages/CustomersPage';
import { FoodDiaryPage } from './pages/FoodDiaryPage';
import { HistoryPage } from './pages/HistoryPage';
import { KnowledgePage } from './pages/KnowledgePage';
import { MealPlannerPage } from './pages/MealPlannerPage';
import { MicronutrientsPage } from './pages/MicronutrientsPage';
import { OverviewPage } from './pages/OverviewPage';
import { PortionsPage } from './pages/PortionsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SourcesPage } from './pages/SourcesPage';
import {
  buildNutritionSummaryText,
  copySummaryToClipboard,
  triggerPrintPdf,
} from './services/exportService';
import { CustomerWorkspaceBundle } from './types/customer';

const ALWAYS_ALLOWED_TABS: NavTabId[] = ['profile', 'knowledge', 'sources', 'customers'];
const LOGGING_ALLOWED_WHEN_SUPERVISED: NavTabId[] = ['diary', 'micronutrients'];

interface NutritionWorkspaceProps {
  storageMode: 'local' | 'cloud';
  customerId: string | null;
  initialBundle?: CustomerWorkspaceBundle;
  onCloudBundleChange?: (customerId: string, nextBundle: CustomerWorkspaceBundle) => void;
  activeTab: NavTabId;
  setActiveTab: (tab: NavTabId) => void;
  headerAccountSlot: React.ReactNode;
  topBannerSlot: React.ReactNode;
}

const NutritionWorkspace: React.FC<NutritionWorkspaceProps> = ({
  storageMode,
  customerId,
  initialBundle,
  onCloudBundleChange,
  activeTab,
  setActiveTab,
  headerAccountSlot,
  topBannerSlot,
}) => {
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);
  const [expandDiaryMealRatios, setExpandDiaryMealRatios] = useState<boolean>(false);
  const [plannerFocusDate, setPlannerFocusDate] = useState<string | null>(null);
  const [macroModalOpen, setMacroModalOpen] = useState<boolean>(false);
  const [overviewPdfOpen, setOverviewPdfOpen] = useState<boolean>(false);

  const { profile, updateProfile, replaceProfile, resetProfile } = useUserProfile({
    storageMode,
    initialProfile: initialBundle?.profile,
  });
  const { plan, portions, mealDistribution } = useNutritionPlan(profile);
  const isClinicalHardBlockCondition =
    profile.specialCondition === 'medical_condition' ||
    profile.specialCondition === 'eating_disorder_risk';
  const hardBlocked = !plan.safety.isValidInput || isClinicalHardBlockCondition;
  const allowSupervisedLogging =
    plan.safety.isValidInput &&
    isClinicalHardBlockCondition &&
    LOGGING_ALLOWED_WHEN_SUPERVISED.includes(activeTab);
  const tabBlocked =
    hardBlocked && !ALWAYS_ALLOWED_TABS.includes(activeTab) && !allowSupervisedLogging;

  const diaryState = useFoodDiary(profile, plan, hardBlocked, replaceProfile, {
    storageMode,
    initialBundle,
  });

  // Skip very first emission on mount so opening a customer doesn't write unnecessarily
  const hasMountedRef = useRef<boolean>(false);
  useEffect(() => {
    if (storageMode !== 'cloud' || !customerId || !onCloudBundleChange) return;
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    onCloudBundleChange(customerId, diaryState.workspaceBundle);
  }, [storageMode, customerId, onCloudBundleChange, diaryState.workspaceBundle]);

  useEffect(() => {
    if (!pendingScrollId) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const el = document.getElementById(pendingScrollId);
        if (el) {
          el.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
        setPendingScrollId(null);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [activeTab, pendingScrollId]);

  const handleNavigate = (tab: string) => {
    if (tab === 'diary-today') {
      diaryState.setSelectedDate(diaryState.todayStr);
      setActiveTab('diary');
      return;
    }
    if (tab === 'diary-hydration') {
      diaryState.setSelectedDate(diaryState.todayStr);
      setActiveTab('diary');
      setPendingScrollId('hydration-tracker-section');
      return;
    }
    if (tab === 'meals' || tab === 'diary-meals') {
      diaryState.setSelectedDate(diaryState.todayStr);
      setExpandDiaryMealRatios(true);
      setActiveTab('diary');
      setPendingScrollId('diary-meal-settings-section');
      return;
    }
    setActiveTab(tab as NavTabId);
  };

  const handleSwitchToMacroAdjust = () => {
    setMacroModalOpen(true);
  };

  const handleOpenMealPlanner = (date?: string) => {
    if (date) setPlannerFocusDate(date);
    setActiveTab('planner');
  };

  const handleCopySummary = async () => {
    if (hardBlocked) return false;
    const text = buildNutritionSummaryText(profile, plan, portions, mealDistribution);
    return copySummaryToClipboard(text);
  };

  return (
    <DashboardLayout
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
      }}
      onCopySummary={handleCopySummary}
      onPrint={() => {
        if (hardBlocked) return;
        if (activeTab === 'overview') {
          setOverviewPdfOpen(true);
          return;
        }
        triggerPrintPdf();
      }}
      exportDisabled={hardBlocked}
      onReset={resetProfile}
      headerAccountSlot={headerAccountSlot}
      topBannerSlot={activeTab !== 'customers' ? topBannerSlot : null}
    >
      {activeTab === 'customers' && (
        <CustomersPage onOpenCustomerDashboard={() => setActiveTab('overview')} />
      )}

      {tabBlocked && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
          <SafetyBanner safety={plan.safety} />
          <p className="text-sm text-slate-700 leading-relaxed">
            {!plan.safety.isValidInput
              ? 'Hồ sơ hiện tại chưa hợp lệ nên hệ thống tạm khóa hiển thị và xuất kế hoạch dinh dưỡng cá nhân hóa (không sử dụng giá trị thay thế).'
              : 'Hồ sơ thuộc nhóm có bệnh lý đặc biệt hoặc nguy cơ rối loạn ăn uống cần giám sát y khoa. Hệ thống tạm khóa lập kế hoạch tự động; vui lòng tham vấn bác sĩ hoặc chuyên gia dinh dưỡng trước khi áp dụng.'}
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

      {!tabBlocked &&
        (activeTab === 'diary' ||
          activeTab === 'planner' ||
          activeTab === 'micronutrients' ||
          activeTab === 'history' ||
          activeTab === 'portions') && <SafetyBanner safety={plan.safety} />}

      {!hardBlocked && activeTab === 'overview' && (
        <OverviewPage
          profile={profile}
          plan={plan}
          portions={portions}
          mealDistribution={mealDistribution}
          todayDiary={diaryState.todayDiary}
          todaySummary={diaryState.todaySummary}
          todayHydrationSummary={diaryState.todayHydrationSummary}
          todayMicronutrientSummary={diaryState.todayMicronutrientSummary}
          trackedMicronutrientIds={diaryState.trackedMicronutrientIds}
          trackedFattyAcidIds={diaryState.trackedFattyAcidIds}
          referenceStandard={diaryState.appSettings.micronutrientReferenceStandard ?? 'vdd2025'}
          ironBioavailability={diaryState.appSettings.vddIronBioavailability ?? '10'}
          zincAbsorption={diaryState.appSettings.vddZincAbsorption ?? 'medium'}
          preferences={diaryState.preferences}
          allFoods={diaryState.allFoods}
          showInternationalBmi={Boolean(diaryState.appSettings.showInternationalBmi)}
          onToggleShowInternationalBmi={(showInternationalBmi) =>
            diaryState.setAppSettings((prev) => ({ ...prev, showInternationalBmi }))
          }
          onOpenPdfExport={() => setOverviewPdfOpen(true)}
          onChangeGoal={(goal) =>
            updateProfile({
              goal,
              macroOverride: null,
              ...(goal === 'maintain' ? { weightChangeRateKgPerWeek: null } : {}),
            })
          }
          onChangeWeightRate={(weightChangeRateKgPerWeek) =>
            updateProfile({ weightChangeRateKgPerWeek })
          }
          onNavigate={handleNavigate}
        />
      )}

      {(!hardBlocked || allowSupervisedLogging) && activeTab === 'diary' && (
        <FoodDiaryPage
          profile={profile}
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
          onOpenMacroAdjust={handleSwitchToMacroAdjust}
          hasMealPlan={Boolean(diaryState.mealPlan)}
          mealPlan={diaryState.mealPlan}
          mealPlanDurationDays={diaryState.mealPlan?.durationDays ?? null}
          onOpenMealPlanner={handleOpenMealPlanner}
          mealDistribution={mealDistribution}
          onUpdateProfile={updateProfile}
          autoExpandMealRatios={expandDiaryMealRatios}
          onConsumeAutoExpandMealRatios={() => setExpandDiaryMealRatios(false)}
          onAddFood={(params) => diaryState.addFoodToMeal(params)}
          onAddLynaProduct={(params) => diaryState.addLynaProductToDiaryMeal(params)}
          onUpdateItemWeight={diaryState.updateItemWeight}
          onUpdateLynaServings={diaryState.updateLynaDiaryItemServings}
          onHideLynaProduct={diaryState.toggleHideLynaProduct}
          onToggleHideLynaSuggestions={diaryState.toggleHideLynaSuggestions}
          onResetHiddenLynaProducts={diaryState.resetHiddenLynaProducts}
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
          timezone={diaryState.appSettings.timezone}
          hydrationLogs={diaryState.hydrationLogs}
          activeHydrationLog={diaryState.activeHydrationLog}
          activeHydrationSummary={diaryState.activeHydrationSummary}
          hydrationSettings={diaryState.hydrationSettings}
          onUpdateHydrationSettings={diaryState.setHydrationSettings}
          onAddHydrationEntry={diaryState.addHydrationEntry}
          onUpdateHydrationEntry={diaryState.updateHydrationEntry}
          onRemoveHydrationEntry={diaryState.removeHydrationEntry}
          onLinkExistingMealItemToHydration={diaryState.linkExistingMealItemToHydration}
        />
      )}

      {!hardBlocked && activeTab === 'planner' && (
        <MealPlannerPage
          profile={profile}
          planSummary={plan}
          todayStr={diaryState.todayStr}
          timezone={diaryState.appSettings.timezone}
          mealPlan={diaryState.mealPlan}
          diaries={diaryState.diaries}
          allFoods={diaryState.allFoods}
          customRecipes={diaryState.customRecipes}
          preferences={diaryState.preferences}
          trackedMicronutrientIds={diaryState.trackedMicronutrientIds}
          referenceStandard={diaryState.appSettings.micronutrientReferenceStandard ?? 'vdd2025'}
          ironBioavailability={diaryState.appSettings.vddIronBioavailability ?? '10'}
          zincAbsorption={diaryState.appSettings.vddZincAbsorption ?? 'medium'}
          storageWarning={diaryState.storageWarning}
          onCreatePlan={diaryState.createOrGenerateMealPlan}
          onRegenerateAll={diaryState.regenerateAllMealPlanDays}
          onRegenerateDay={diaryState.regenerateSingleMealPlanDay}
          onRegenerateMeal={diaryState.regenerateSingleMealInMealPlan}
          onSwapItem={diaryState.swapMealPlanItem}
          onToggleLockItem={diaryState.toggleLockMealPlanItem}
          onAddFoodToPlanMeal={diaryState.addFoodToMealPlanMeal}
          onAddLynaProductToPlanMeal={diaryState.addLynaProductToMealPlanMeal}
          onUpdateLynaPlanItemServings={diaryState.updateLynaMealPlanItemServings}
          onHideLynaProduct={diaryState.toggleHideLynaProduct}
          onToggleHideLynaSuggestions={diaryState.toggleHideLynaSuggestions}
          onResetHiddenLynaProducts={diaryState.resetHiddenLynaProducts}
          onRemoveItemFromPlan={diaryState.removeItemFromMealPlan}
          onSkipMeal={diaryState.skipMealInMealPlan}
          onRestoreMeal={diaryState.restoreMealInMealPlan}
          onChangeDayRedistribution={diaryState.changeMealPlanDayRedistribution}
          onDeletePlan={diaryState.deleteMealPlan}
          onConfirmItemsToDiary={diaryState.confirmMealPlanWholeMealToDiary}
          onToggleFavorite={diaryState.toggleFavoriteFood}
          onSaveCustomFood={diaryState.addCustomFood}
          onSaveRecipe={diaryState.saveRecipe}
          onDeleteRecipe={diaryState.deleteRecipe}
          onUpdateProfile={updateProfile}
          initialFocusDate={plannerFocusDate}
          onConsumeFocusDate={() => setPlannerFocusDate(null)}
          onOpenDiaryDate={(date) => {
            diaryState.setSelectedDate(date);
            setActiveTab('diary');
          }}
          onNavigateProfile={() => setActiveTab('profile')}
          onNavigateMacroAdjust={handleSwitchToMacroAdjust}
          onNavigateMealDistribution={() => handleNavigate('diary-meals')}
        />
      )}

      {(!hardBlocked || allowSupervisedLogging) && activeTab === 'micronutrients' && (
        <MicronutrientsPage
          profile={profile}
          todayStr={diaryState.todayStr}
          selectedDate={diaryState.selectedDate}
          isSelectedDateFuture={diaryState.isSelectedDateFuture}
          diaries={diaryState.diaries}
          activeDiary={diaryState.activeDiary}
          mealPlan={diaryState.mealPlan}
          activeSummary={diaryState.activeMicronutrientSummary}
          activeHydrationSummary={diaryState.activeHydrationSummary}
          allFoods={diaryState.allFoods}
          preferences={diaryState.preferences}
          trackedMicronutrientIds={diaryState.trackedMicronutrientIds}
          trackedFattyAcidIds={diaryState.trackedFattyAcidIds}
          referenceStandard={diaryState.appSettings.micronutrientReferenceStandard ?? 'vdd2025'}
          ironBioavailability={diaryState.appSettings.vddIronBioavailability ?? '10'}
          zincAbsorption={diaryState.appSettings.vddZincAbsorption ?? 'medium'}
          onChangeReferenceStandard={(micronutrientReferenceStandard) =>
            diaryState.setAppSettings((prev) => ({ ...prev, micronutrientReferenceStandard }))
          }
          onChangeIronBioavailability={(vddIronBioavailability) =>
            diaryState.setAppSettings((prev) => ({ ...prev, vddIronBioavailability }))
          }
          onChangeZincAbsorption={(vddZincAbsorption) =>
            diaryState.setAppSettings((prev) => ({ ...prev, vddZincAbsorption }))
          }
          onToggleTrackedMicronutrient={diaryState.toggleTrackedMicronutrient}
          onSetTrackedMicronutrients={diaryState.setTrackedMicronutrientIds}
          onToggleTrackedFattyAcid={diaryState.toggleTrackedFattyAcid}
          onSetTrackedFattyAcids={diaryState.setTrackedFattyAcidIds}
          onResetTrackedMicronutrients={diaryState.resetTrackedMicronutrients}
          onSelectDate={diaryState.setSelectedDate}
          onToggleComplete={diaryState.toggleDayComplete}
          onAddFood={(params) => diaryState.addFoodToMeal(params)}
          onAddLynaProduct={(params) => diaryState.addLynaProductToDiaryMeal(params)}
          onHideLynaProduct={diaryState.toggleHideLynaProduct}
          onToggleHideLynaSuggestions={diaryState.toggleHideLynaSuggestions}
          onResetHiddenLynaProducts={diaryState.resetHiddenLynaProducts}
          onReplaceMealItem={diaryState.replaceMealItem}
          onApplyRetrospectiveEstimate={diaryState.applyRetrospectiveMicronutrientEstimate}
          onExportMicronutrientsCsv={diaryState.exportMicronutrientsCsv}
          onExportHydrationCsv={diaryState.exportHydrationCsv}
        />
      )}

      {!hardBlocked && activeTab === 'history' && (
        <HistoryPage
          todayStr={diaryState.todayStr}
          diaries={diaryState.diaries}
          weightLogs={diaryState.weightLogs}
          currentWeightKg={profile.weightKg}
          targetWeightKg={profile.targetWeightKg}
          onAddWeightEntry={diaryState.addWeightLogEntry}
          onRemoveWeightEntry={diaryState.removeWeightLogEntry}
          onSyncProfileWeight={(weightKg) => updateProfile({ weightKg })}
          onExportJson={diaryState.exportJsonBackup}
          onExportCsv={diaryState.exportCsvBackup}
          onExportMicronutrientsCsv={diaryState.exportMicronutrientsCsv}
          onExportHydrationCsv={diaryState.exportHydrationCsv}
          onImportJson={diaryState.importJsonBackup}
          onClearAllDiaries={diaryState.clearAllDiaries}
        />
      )}

      {activeTab === 'profile' && (
        <ProfilePage
          profile={profile}
          plan={plan}
          supervisedMode={isClinicalHardBlockCondition}
          allFoods={diaryState.allFoods}
          preferences={diaryState.preferences}
          ironBioavailability={diaryState.appSettings.vddIronBioavailability ?? '10'}
          zincAbsorption={diaryState.appSettings.vddZincAbsorption ?? 'medium'}
          onChangeIronBioavailability={(vddIronBioavailability) =>
            diaryState.setAppSettings((prev) => ({ ...prev, vddIronBioavailability }))
          }
          onChangeZincAbsorption={(vddZincAbsorption) =>
            diaryState.setAppSettings((prev) => ({ ...prev, vddZincAbsorption }))
          }
          onUpdate={updateProfile}
          onReset={resetProfile}
          onToggleDietaryPreference={diaryState.toggleDietaryPreference}
          onToggleExcludedFood={diaryState.toggleExcludedFood}
          onOpenMicronutrients={() => setActiveTab('micronutrients')}
        />
      )}

      {!hardBlocked && activeTab === 'portions' && (
        <PortionsPage foods={diaryState.allFoods} customRecipes={diaryState.customRecipes} />
      )}

      {activeTab === 'knowledge' && <KnowledgePage />}

      {activeTab === 'sources' && <SourcesPage />}

      <MacroAdjustModal
        isOpen={macroModalOpen && !hardBlocked}
        macros={plan.macros}
        hasOverride={Boolean(profile.macroOverride)}
        onChangeOverride={(macroOverride) => updateProfile({ macroOverride })}
        onClose={() => setMacroModalOpen(false)}
      />

      {overviewPdfOpen && !hardBlocked && (
        <OverviewPdfPreviewModal
          profile={profile}
          plan={plan}
          preferences={diaryState.preferences}
          allFoods={diaryState.allFoods}
          todayDiary={diaryState.todayDiary}
          todayMicronutrientSummary={diaryState.todayMicronutrientSummary}
          trackedMicronutrientIds={diaryState.trackedMicronutrientIds}
          trackedFattyAcidIds={diaryState.trackedFattyAcidIds}
          referenceStandard={diaryState.appSettings.micronutrientReferenceStandard ?? 'vdd2025'}
          ironBioavailability={diaryState.appSettings.vddIronBioavailability ?? '10'}
          zincAbsorption={diaryState.appSettings.vddZincAbsorption ?? 'medium'}
          showInternationalBmi={Boolean(diaryState.appSettings.showInternationalBmi)}
          onToggleShowInternationalBmi={(showInternationalBmi) =>
            diaryState.setAppSettings((prev) => ({ ...prev, showInternationalBmi }))
          }
          onClose={() => setOverviewPdfOpen(false)}
        />
      )}
    </DashboardLayout>
  );
};

const AppShell: React.FC = () => {
  const { user } = useAuth();
  const {
    isCloudMode,
    activeCustomerId,
    activeBundle,
    workspaceRevision,
    bundleLoading,
    bundleError,
    customersLoading,
    legacyLocalSummary,
    migrationModalOpen,
    openMigrationModal,
    closeMigrationModal,
    scheduleBundleSync,
    selectCustomer,
  } = useCustomerWorkspace();

  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const [accountSettingsOpen, setAccountSettingsOpen] = useState<boolean>(false);

  const headerAccountSlot = (
    <AccountHeaderControls
      onOpenCustomersPage={() => setActiveTab('customers')}
      onOpenAccountSettings={() => setAccountSettingsOpen(true)}
    />
  );

  const topBannerSlot = (
    <ActiveCustomerContextBanner onOpenCustomersPage={() => setActiveTab('customers')} />
  );

  const renderBody = () => {
    // 1. Guest Mode (unauthenticated): 100% local LocalStorage workflow
    if (!isCloudMode || !user) {
      return (
        <NutritionWorkspace
          key="guest-local"
          storageMode="local"
          customerId={null}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          headerAccountSlot={headerAccountSlot}
          topBannerSlot={null}
        />
      );
    }

    // 2. Authenticated Cloud Mode with loaded customer bundle:
    // Mounting with a customer-scoped React key guarantees ZERO cross-customer state bleed!
    if (activeCustomerId && activeBundle && !bundleLoading) {
      return (
        <NutritionWorkspace
          key={`cloud:${user.id}:${activeCustomerId}:rev${workspaceRevision}`}
          storageMode="cloud"
          customerId={activeCustomerId}
          initialBundle={activeBundle}
          onCloudBundleChange={scheduleBundleSync}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          headerAccountSlot={headerAccountSlot}
          topBannerSlot={topBannerSlot}
        />
      );
    }

    // 3. Authenticated Cloud Mode while loading a customer OR when user has 0 customers yet
    return (
      <DashboardLayout
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onCopySummary={async () => false}
        onPrint={() => {}}
        exportDisabled={true}
        onReset={() => {}}
        hideResetButton={true}
        headerAccountSlot={headerAccountSlot}
        topBannerSlot={activeTab !== 'customers' ? topBannerSlot : null}
      >
        {activeTab === 'customers' ? (
          <CustomersPage onOpenCustomerDashboard={() => setActiveTab('overview')} />
        ) : activeTab === 'portions' ? (
          <PortionsPage foods={FOOD_DATABASE_V2} customRecipes={[]} />
        ) : activeTab === 'knowledge' ? (
          <KnowledgePage />
        ) : activeTab === 'sources' ? (
          <SourcesPage />
        ) : bundleLoading || customersLoading ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3">
            <Loader2 className="w-7 h-7 animate-spin text-[#176B57] mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              Đang tải dữ liệu hồ sơ khách hàng từ Supabase...
            </p>
            <p className="text-xs text-slate-500">
              Hệ thống bảo vệ đồng bộ độc lập để tránh lẫn dữ liệu giữa các hồ sơ.
            </p>
          </div>
        ) : bundleError ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3">
            <p className="text-sm font-bold text-rose-700">{bundleError}</p>
            <div className="flex justify-center gap-2">
              {activeCustomerId && (
                <button
                  type="button"
                  onClick={() => void selectCustomer(activeCustomerId)}
                  className="px-4 py-2 rounded-xl bg-[#176B57] text-white text-xs font-semibold"
                >
                  Thử tải lại
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('customers')}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Quay lại Khách hàng của tôi
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#176B57]/10 text-[#176B57] mx-auto flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-900">
                Chọn hoặc tạo hồ sơ khách hàng đầu tiên
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Tài khoản của bạn hiện chưa có hồ sơ khách hàng nào đang mở. Tạo hồ sơ dinh dưỡng
                cho chính bạn, thêm khách hàng mới hoặc chuyển dữ liệu cũ từ thiết bị này.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('customers')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
              >
                <UserPlus className="w-4 h-4" />
                Mở trang Khách hàng của tôi
              </button>
              {legacyLocalSummary?.hasMeaningfulData && (
                <button
                  type="button"
                  onClick={openMigrationModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#176B57] text-[#176B57] hover:bg-[#176B57]/5 text-xs font-semibold"
                >
                  <CloudUpload className="w-4 h-4" />
                  Chuyển dữ liệu từ thiết bị này
                </button>
              )}
            </div>
          </div>
        )}
      </DashboardLayout>
    );
  };

  return (
    <>
      {renderBody()}
      <AuthModal />
      <AccountSettingsModal
        open={accountSettingsOpen}
        onClose={() => setAccountSettingsOpen(false)}
      />
      <LocalMigrationModal
        open={migrationModalOpen}
        onClose={closeMigrationModal}
        onCompleted={() => setActiveTab('overview')}
      />
    </>
  );
};

export function App() {
  return (
    <AuthProvider>
      <CustomerWorkspaceProvider>
        <AppShell />
      </CustomerWorkspaceProvider>
    </AuthProvider>
  );
}

export default App;
