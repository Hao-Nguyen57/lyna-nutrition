import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Droplets,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { MICRONUTRIENT_DEFINITIONS } from '../../data/micronutrientDefinitions';
import {
  buildVdd2025ProfileRecommendations,
  Vdd2025IronBioavailability,
  Vdd2025MicronutrientTarget,
  Vdd2025ZincAbsorption,
} from '../../lib/vdd2025/vdd2025Engine';
import { MacroRatioOverride, UserProfile } from '../../types/user';
import { formatNumber } from '../../utils/format';

interface Vdd2025PersonalizedRecommendationCardProps {
  profile: UserProfile;
  targetKcal?: number | null;
  ironBioavailability?: Vdd2025IronBioavailability;
  zincAbsorption?: Vdd2025ZincAbsorption;
  onChangeIronBioavailability?: (val: Vdd2025IronBioavailability) => void;
  onChangeZincAbsorption?: (val: Vdd2025ZincAbsorption) => void;
  onApplyVddMacroOverride?: (override: MacroRatioOverride) => void;
  onOpenMicronutrients?: () => void;
  /** Default collapsed micronutrient table on ProfilePage to keep page tidy */
  defaultExpandedTable?: boolean;
}

export const Vdd2025PersonalizedRecommendationCard: React.FC<
  Vdd2025PersonalizedRecommendationCardProps
> = ({
  profile,
  targetKcal,
  ironBioavailability: controlledIronBio,
  zincAbsorption: controlledZincAbs,
  onChangeIronBioavailability,
  onChangeZincAbsorption,
  onApplyVddMacroOverride,
  onOpenMicronutrients,
  defaultExpandedTable = true,
}) => {
  const [localIronBio, setLocalIronBio] = useState<Vdd2025IronBioavailability>('10');
  const [localZincAbs, setLocalZincAbs] = useState<Vdd2025ZincAbsorption>('medium');
  const ironBio = controlledIronBio ?? localIronBio;
  const zincAbs = controlledZincAbs ?? localZincAbs;
  const setIronBio = (val: Vdd2025IronBioavailability) => {
    setLocalIronBio(val);
    onChangeIronBioavailability?.(val);
  };
  const setZincAbs = (val: Vdd2025ZincAbsorption) => {
    setLocalZincAbs(val);
    onChangeZincAbsorption?.(val);
  };
  const [groupTab, setGroupTab] = useState<'all' | 'vitamin' | 'mineral' | 'fatty_acid'>('all');
  const [tableOpen, setTableOpen] = useState<boolean>(defaultExpandedTable);
  const [appliedFlash, setAppliedFlash] = useState(false);

  const rec = useMemo(
    () =>
      buildVdd2025ProfileRecommendations(profile, targetKcal, {
        ironBioavailability: ironBio,
        zincAbsorption: zincAbs,
      }),
    [profile, targetKcal, ironBio, zincAbs]
  );

  const allTargets: Vdd2025MicronutrientTarget[] = useMemo(() => {
    const trackedList = MICRONUTRIENT_DEFINITIONS.map(
      (def) => rec.trackedMicronutrients[def.id]
    );
    return [...trackedList, ...rec.additionalMicronutrients];
  }, [rec]);

  const filteredTargets = useMemo(() => {
    if (groupTab === 'fatty_acid') return [];
    if (groupTab === 'all') return allTargets;
    return allTargets.filter((t) => t.group === groupTab);
  }, [allTargets, groupTab]);

  const showFattyAcidsInTable = groupTab === 'all' || groupTab === 'fatty_acid';

  const vitaminCount = useMemo(
    () => allTargets.filter((t) => t.group === 'vitamin').length,
    [allTargets]
  );
  const mineralCount = useMemo(
    () => allTargets.filter((t) => t.group === 'mineral').length,
    [allTargets]
  );

  const handleApplyMacro = () => {
    if (!onApplyVddMacroOverride) return;
    onApplyVddMacroOverride(rec.macros.applicableMacroOverride);
    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 2000);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Đề xuất Macro, Vitamin &amp; Khoáng chất theo hồ sơ cá nhân
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#176B57]/12 text-[#176B57]">
                Viện Dinh dưỡng VN 2025
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Đối tượng xác định từ hồ sơ:{' '}
              <strong className="text-slate-900">{rec.classification.summaryLabel}</strong> · Cân
              nặng {profile.weightKg} kg
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {onApplyVddMacroOverride && (
            <button
              type="button"
              onClick={handleApplyMacro}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold transition-colors"
            >
              {appliedFlash ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Đã áp dụng tỷ lệ Macro VDD 2025
                </>
              ) : (
                <>
                  Áp dụng tỷ lệ Macro VDD 2025 ({rec.macros.applicableMacroOverride.proteinPercent}/
                  {rec.macros.applicableMacroOverride.carbPercent}/
                  {rec.macros.applicableMacroOverride.lipidPercent}%)
                </>
              )}
            </button>
          )}
          {onOpenMicronutrients && (
            <button
              type="button"
              onClick={onOpenMicronutrients}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 border border-slate-200 text-xs font-semibold text-[#176B57] transition-colors"
            >
              Đối chiếu bữa ăn hôm nay
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Clinical caution if special population / out-of-range age / fluid restriction */}
      {rec.classification.cautionMessage && (
        <div className="rounded-xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 p-3.5 flex items-start gap-2.5 text-xs text-[#8c5d12]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{rec.classification.cautionMessage}</span>
        </div>
      )}

      {/* Explicit AMDR vs weight-minimum protein conflict disclosure BEFORE apply */}
      {rec.macros.amdrConflict?.hasConflict && (
        <div className="rounded-xl border border-[#C76C58]/40 bg-[#C76C58]/10 p-3.5 flex items-start gap-2.5 text-xs text-[#9a4635]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#C76C58]" />
          <div className="space-y-1 leading-relaxed">
            <strong className="block">
              Lưu ý xung đột giữa mốc đạm theo cân nặng và khoảng AMDR VDD 2025
            </strong>
            <p>{rec.macros.amdrConflict.message}</p>
          </div>
        </div>
      )}

      {/* Macro + Energy + Water personalized proposal cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Energy */}
        <div className="rounded-xl bg-[#F3F6F5] p-3.5 space-y-1">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
            Năng lượng tham chiếu VDD
          </span>
          <p className="text-lg font-bold text-[#176B57]">
            {formatNumber(rec.macros.vddReferenceEnergyKcal)} kcal/ngày
          </p>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Theo Bảng 5 ({rec.classification.ageBracketLabel}, {rec.classification.palLabel.toLowerCase()})
            {rec.macros.maternalEnergyDeltaKcal > 0
              ? `, đã cộng +${rec.macros.maternalEnergyDeltaKcal} kcal/ngày`
              : ''}
            . Mức tính gram bên cạnh: <strong>{formatNumber(rec.macros.energyBasisKcal)} kcal</strong>{' '}
            (tổng Macro: {formatNumber(rec.macros.totalMacroKcal)} kcal
            {rec.macros.roundingDiffKcal !== 0
              ? `, chênh làm tròn ${rec.macros.roundingDiffKcal > 0 ? '+' : ''}${rec.macros.roundingDiffKcal} kcal`
              : ''}
            ).
          </p>
        </div>

        {/* Protein */}
        <div className="rounded-xl bg-[#F3F6F5] p-3.5 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              Protein đề xuất
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#4D86C5]/15 text-[#376ba6]">
              AMDR {rec.macros.protein.amdrMinPct}–{rec.macros.protein.amdrMaxPct}%
            </span>
          </div>
          <p className="text-lg font-bold text-slate-900">
            {rec.macros.protein.suggestedGrams} g/ngày{' '}
            <span className="text-xs font-semibold text-[#376ba6]">
              ({rec.macros.protein.suggestedPct}%)
            </span>
          </p>
          <p className="text-[11px] text-slate-600 leading-relaxed">{rec.macros.protein.note}</p>
        </div>

        {/* Lipid */}
        <div className="rounded-xl bg-[#F3F6F5] p-3.5 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              Lipid &amp; Axit béo
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12]">
              AMDR {rec.macros.lipid.amdrMinPct}–{rec.macros.lipid.amdrMaxPct}%
            </span>
          </div>
          <p className="text-lg font-bold text-slate-900">
            {rec.macros.lipid.suggestedGrams} g/ngày{' '}
            <span className="text-xs font-semibold text-[#8c5d12]">
              ({rec.macros.lipid.suggestedPct}%)
            </span>
          </p>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Omega-3:{' '}
            <strong>
              {rec.macros.lipid.omega3G.toLocaleString('vi-VN', {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}{' '}
              g
            </strong>{' '}
            · Omega-6: <strong>{rec.macros.lipid.omega6Display}</strong> · DHA+EPA:{' '}
            <strong>{rec.macros.lipid.epaDhaDisplay}</strong>. Béo no{' '}
            {rec.macros.lipid.saturatedFatPct}, trans {rec.macros.lipid.transFatPct}.
          </p>
        </div>

        {/* Glucid, Fiber & Water */}
        <div className="rounded-xl bg-[#F3F6F5] p-3.5 space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              Glucid, Chất xơ &amp; Nước
            </span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#54A987]/15 text-[#176B57]">
              AMDR {rec.macros.glucid.amdrMinPct}–{rec.macros.glucid.amdrMaxPct}%
            </span>
          </div>
          <p className="text-lg font-bold text-slate-900">
            {rec.macros.glucid.suggestedGrams} g/ngày{' '}
            <span className="text-xs font-semibold text-[#176B57]">
              ({rec.macros.glucid.suggestedPct}%)
            </span>
          </p>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Chất xơ <strong>&gt; {rec.macros.fiber.minGrams} g</strong> · Đường ngọt{' '}
            <strong>≤ {rec.macros.freeSugars.max10PctGrams} g</strong> (tốt hơn &lt;{' '}
            {rec.macros.freeSugars.ideal5PctGrams} g).
          </p>
          <p className="text-[11px] text-[#376ba6] font-medium flex items-center gap-1 pt-0.5">
            <Droplets className="w-3 h-3 shrink-0" />
            Nước: {formatNumber(rec.macros.water.recommendedMl)} mL ({rec.macros.water.mlPerKg}{' '}
            mL/kg)
          </p>
        </div>
      </div>

      {/* Personalized Vitamin & Mineral table section */}
      <div className="space-y-3 pt-1 border-t border-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Bảng đề xuất {allTargets.length} Vitamin, Khoáng chất &amp;{' '}
              {rec.essentialFattyAcids.length} Axit béo thiết yếu cho hồ sơ của bạn
            </h3>
            <p className="text-[11px] text-slate-500">
              Tính riêng cho <strong>{rec.classification.summaryLabel}</strong> theo Mục 3.5.3, Bảng
              9–10 và Phụ lục 5–7 VDD 2025.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTableOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-slate-200/70 text-xs font-semibold text-slate-700 no-print"
          >
            {tableOpen ? 'Thu gọn bảng vi chất' : `Xem đủ ${allTargets.length} vi chất đề xuất`}
            {tableOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {tableOpen && (
          <div className="space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2 no-print">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    {
                      id: 'all',
                      label: `Tất cả (${allTargets.length + rec.essentialFattyAcids.length})`,
                    },
                    { id: 'vitamin', label: `Vitamin (${vitaminCount})` },
                    { id: 'mineral', label: `Khoáng chất & Điện giải (${mineralCount})` },
                    {
                      id: 'fatty_acid',
                      label: `Axit béo thiết yếu (${rec.essentialFattyAcids.length})`,
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setGroupTab(t.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      groupTab === t.id
                        ? 'bg-[#176B57] text-white'
                        : 'bg-[#F3F6F5] text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold text-slate-500">Sắt SHK:</span>
                {(['10', '15'] as const).map((bio) => (
                  <button
                    key={bio}
                    type="button"
                    onClick={() => setIronBio(bio)}
                    className={`px-2 py-1 rounded-lg font-semibold border ${
                      ironBio === bio
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {bio}%
                  </button>
                ))}
                <span className="font-semibold text-slate-500 ml-1">Kẽm hấp thu:</span>
                {(
                  [
                    { id: 'medium', label: 'Vừa 30%' },
                    { id: 'high', label: 'Tốt 50%' },
                    { id: 'low', label: 'Kém 15%' },
                  ] as const
                ).map((zn) => (
                  <button
                    key={zn.id}
                    type="button"
                    onClick={() => setZincAbs(zn.id)}
                    className={`px-2 py-1 rounded-lg font-semibold border ${
                      zincAbs === zn.id
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {zn.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                    <th className="py-2 px-3">Vi chất</th>
                    <th className="py-2 px-3">Đề xuất cho hồ sơ</th>
                    <th className="py-2 px-3">Ngưỡng tối đa (UL)</th>
                    <th className="py-2 px-3">Ghi chú &amp; Bảng gốc VDD 2025</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {showFattyAcidsInTable &&
                    rec.essentialFattyAcids.map((efa) => (
                      <tr key={efa.id} className="align-top bg-[#F9FBFA] hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">{efa.labelVi}</div>
                          <div className="text-[10px] text-[#176B57]">
                            Axit béo thiết yếu (PUFA)
                          </div>
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span
                            className={`font-bold ${
                              efa.isUnconfirmedGap ? 'text-[#8c5d12]' : 'text-[#176B57]'
                            }`}
                          >
                            {efa.targetDisplay}
                          </span>
                          <span
                            className={`ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              efa.isUnconfirmedGap || efa.isFallbackSource
                                ? 'bg-[#E5AD52]/20 text-[#8c5d12]'
                                : 'bg-[#176B57]/10 text-[#176B57]'
                            }`}
                          >
                            {efa.isUnconfirmedGap
                              ? 'Chưa xác nhận'
                              : efa.isFallbackSource
                              ? 'Nguồn thay thế'
                              : efa.kind}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-500 whitespace-nowrap">—</td>
                        <td className="py-2 px-3 text-slate-600 leading-relaxed">
                          <div>{efa.note}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {efa.sourceLabel} · {efa.tableRef}
                          </div>
                        </td>
                      </tr>
                    ))}
                  {filteredTargets.map((t) => (
                    <tr key={t.id} className="align-top hover:bg-slate-50/70">
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{t.labelVi}</div>
                        <div className="text-[10px] text-slate-400">
                          {t.trackedInDiary ? 'Có đối chiếu nhật ký bữa ăn' : 'Tham khảo mở rộng VDD'}
                        </div>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="font-bold text-[#176B57]">
                          {t.kind === 'GUIDELINE_LIMIT' ? '< ' : ''}
                          {t.targetValue.toLocaleString('vi-VN')} {t.unit}
                        </span>
                        <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#176B57]/10 text-[#176B57]">
                          {t.kind === 'GUIDELINE_LIMIT' ? 'Giới hạn DG' : t.kind}
                        </span>
                        {t.dgLabel && t.kind !== 'GUIDELINE_LIMIT' && (
                          <div className="text-[10px] text-slate-500 mt-0.5">{t.dgLabel}</div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                        {t.ulValue !== null ? (
                          <div>
                            <span>
                              {t.ulValue.toLocaleString('vi-VN')} {t.unit}
                              {t.ulApplicableToTotalDiet ? '' : ' (bổ sung)'}
                            </span>
                            {t.isUlFallbackSource && (
                              <span className="block text-[10px] font-semibold text-[#8c5d12]">
                                Nguồn thay thế: NASEM DRI
                              </span>
                            )}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2 px-3 text-slate-600 leading-relaxed">
                        <div>{t.note}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {t.tableRef}
                          {t.codexNrv !== '—' ? ` · Codex NRV nhãn: ${t.codexNrv}` : ''}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
