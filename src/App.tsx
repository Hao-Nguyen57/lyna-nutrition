import { useState } from 'react';
import { useNutritionPlan } from './hooks/useNutritionPlan';
import { useUserProfile } from './hooks/useUserProfile';
import { DashboardLayout, NavTabId } from './layouts/DashboardLayout';
import { KnowledgePage } from './pages/KnowledgePage';
import { MealDistributionPage } from './pages/MealDistributionPage';
import { NutritionNeedsPage } from './pages/NutritionNeedsPage';
import { OverviewPage } from './pages/OverviewPage';
import { PortionsPage } from './pages/PortionsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SourcesPage } from './pages/SourcesPage';
import { SafetyBanner } from './components/common/SafetyBanner';
import {
  buildNutritionSummaryText,
  copySummaryToClipboard,
  triggerPrintPdf,
} from './services/exportService';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>('overview');
  const { profile, updateProfile, resetProfile } = useUserProfile();
  const { plan, portions, mealDistribution } = useNutritionPlan(profile);
  const blocked = !plan.safety.isValidInput || plan.safety.requiresMedicalSupervision;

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
      onPrint={() => { if (!blocked) triggerPrintPdf(); }}
      exportDisabled={blocked}
      onReset={resetProfile}
    >
      {blocked && !['profile', 'knowledge', 'sources'].includes(activeTab) && (
        <div>
          <SafetyBanner safety={plan.safety} />
          <p className="text-sm text-slate-700">Vui lòng kiểm tra hồ sơ hoặc tham vấn chuyên gia trước khi sử dụng kế hoạch dinh dưỡng.</p>
          <button type="button" className="mt-4 text-[#176B57] font-semibold" onClick={() => setActiveTab('profile')}>Cập nhật hồ sơ →</button>
        </div>
      )}
      {!blocked && activeTab === 'overview' && (
        <OverviewPage
          profile={profile}
          plan={plan}
          portions={portions}
          mealDistribution={mealDistribution}
          onChangeGoal={(goal) => updateProfile({ goal, macroOverride: null })}
          onNavigate={(tab) => setActiveTab(tab as NavTabId)}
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
