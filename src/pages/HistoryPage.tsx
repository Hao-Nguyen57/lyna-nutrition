import React, { useMemo, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import { shiftDateString } from '../lib/diary/dateUtils';
import { buildHistoryReport } from '../lib/diary/historyEngine';
import { DailyDiary } from '../types/diary';
import { formatNumber } from '../utils/format';

interface HistoryPageProps {
  todayStr: string;
  diaries: Record<string, DailyDiary>;
  onExportJson: () => string;
  onExportCsv: () => string;
  onExportMicronutrientsCsv?: () => string;
  onExportHydrationCsv?: () => string;
  onImportJson: (raw: string) => { ok: boolean; error?: string };
  onClearAllDiaries: () => void;
}

type RangePreset = 'today' | '7d' | '14d' | '30d' | 'custom';

export const HistoryPage: React.FC<HistoryPageProps> = ({
  todayStr,
  diaries,
  onExportJson,
  onExportCsv,
  onExportMicronutrientsCsv,
  onExportHydrationCsv,
  onImportJson,
  onClearAllDiaries,
}) => {
  const [preset, setPreset] = useState<RangePreset>('7d');
  const [customStart, setCustomStart] = useState<string>(shiftDateString(todayStr, -6));
  const [customEnd, setCustomEnd] = useState<string>(todayStr);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { startDate, endDate } = useMemo(() => {
    if (preset === 'today') return { startDate: todayStr, endDate: todayStr };
    if (preset === '7d') return { startDate: shiftDateString(todayStr, -6), endDate: todayStr };
    if (preset === '14d') return { startDate: shiftDateString(todayStr, -13), endDate: todayStr };
    if (preset === '30d') return { startDate: shiftDateString(todayStr, -29), endDate: todayStr };
    return {
      startDate: customStart <= customEnd ? customStart : customEnd,
      endDate: customEnd >= customStart ? customEnd : customStart,
    };
  }, [preset, todayStr, customStart, customEnd]);

  const report = useMemo(
    () => buildHistoryReport(diaries, startDate, endDate),
    [diaries, startDate, endDate]
  );

  const chartDays = report.days.filter((d) => d.hasData);

  const avgMacroDonut = useMemo(() => {
    const p = report.allLoggedDaysAvg.proteinG ?? 0;
    const c = report.allLoggedDaysAvg.carbG ?? 0;
    const f = report.allLoggedDaysAvg.fatG ?? 0;
    return [
      { name: 'Protein', value: Math.round(p * 4), color: '#4D86C5' },
      { name: 'Carbohydrate', value: Math.round(c * 4), color: '#54A987' },
      { name: 'Lipid', value: Math.round(f * 9), color: '#DDA649' },
    ];
  }, [report.allLoggedDaysAvg]);

  const hasMacroDonutData = avgMacroDonut.some((d) => d.value > 0);

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportJson(String(reader.result ?? ''));
      setImportMessage(
        res.ok
          ? 'Đã khôi phục dữ liệu JSON thành công.'
          : res.error ?? 'Lỗi nhập tệp JSON.'
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Filter & Backup Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'today', label: 'Hôm nay' },
              { id: '7d', label: '7 ngày' },
              { id: '14d', label: '14 ngày' },
              { id: '30d', label: '30 ngày' },
              { id: 'custom', label: 'Tùy chọn' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPreset(item.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                preset === item.id
                  ? 'bg-[#176B57] text-white border-[#176B57]'
                  : 'bg-[#F3F6F5] text-slate-700 border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customStart}
                max={todayStr}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5"
              />
              <span>→</span>
              <input
                type="date"
                value={customEnd}
                max={todayStr}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                onExportJson(),
                `lyna-nutrition-backup-${todayStr}.json`,
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="w-3.5 h-3.5" />
            Nhập JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={() =>
              downloadFile(
                onExportCsv(),
                `lyna-nutrition-diary-${todayStr}.csv`,
                'text/csv;charset=utf-8;'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Xuất CSV Nhật ký
          </button>

          {onExportMicronutrientsCsv && (
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  onExportMicronutrientsCsv(),
                  `lyna-nutrition-micronutrients-${todayStr}.csv`,
                  'text/csv;charset=utf-8;'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV Vi chất
            </button>
          )}

          {onExportHydrationCsv && (
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  onExportHydrationCsv(),
                  `lyna-nutrition-hydration-${todayStr}.csv`,
                  'text/csv;charset=utf-8;'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV Nước uống
            </button>
          )}

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C76C58]/40 text-xs font-semibold text-[#C76C58] hover:bg-[#C76C58]/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa nhật ký
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearAllDiaries();
                  setConfirmClear(false);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#C76C58] text-white text-xs font-semibold"
              >
                Xác nhận xóa hết
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
              >
                Hủy
              </button>
            </div>
          )}
        </div>
      </div>

      {importMessage && (
        <div className="rounded-xl bg-white border border-[#176B57]/40 px-4 py-2.5 text-xs text-[#176B57] font-medium">
          {importMessage}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
          <span className="text-xs text-slate-500">TB ngày đã hoàn thành</span>
          <p className="text-xl font-bold text-[#176B57] mt-1">
            {report.completeDaysAvg.kcal !== null
              ? `${formatNumber(report.completeDaysAvg.kcal)} kcal`
              : 'Chưa có'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {report.completeDaysCount} ngày hoàn thành
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
          <span className="text-xs text-slate-500">TB tạm tính (mọi ngày có nhập)</span>
          <p className="text-xl font-bold text-slate-900 mt-1">
            {report.allLoggedDaysAvg.kcal !== null
              ? `${formatNumber(report.allLoggedDaysAvg.kcal)} kcal`
              : 'Chưa có'}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {report.loggedDaysCount} ngày có dữ liệu / {report.noDataDaysCount} ngày trống
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
          <span className="text-xs text-slate-500">TB Macro (ngày có dữ liệu)</span>
          <p className="text-sm font-bold text-slate-900 mt-1.5">
            P {report.allLoggedDaysAvg.proteinG ?? '—'}g · C{' '}
            {report.allLoggedDaysAvg.carbG ?? '—'}g · L {report.allLoggedDaysAvg.fatG ?? '—'}g
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Không tính ngày trống vào trung bình
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
          <span className="text-xs text-slate-500">Đánh giá mục tiêu</span>
          <p className="text-sm font-bold text-slate-900 mt-1.5">
            Đạt: <span className="text-[#176B57]">{report.onTargetDaysCount}</span> · Vượt:{' '}
            <span className="text-[#C76C58]">{report.aboveTargetDaysCount}</span>
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            Chưa hoàn thành: {report.incompleteDaysCount} ngày
          </p>
        </div>
      </div>

      {chartDays.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-sm text-slate-500">
          Chưa có dữ liệu nhật ký trong khoảng thời gian từ {startDate} đến {endDate}.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Energy Actual vs Target Chart */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Năng lượng thực tế so với mục tiêu từng ngày (kcal)
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartDays}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="shortDate" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="actualKcal" name="Thực tế (kcal)" fill="#176B57" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="targetKcal" name="Mục tiêu ngày (kcal)" fill="#72B5A0" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Macros Over Time */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Biến động Protein, Carb, Lipid theo ngày (g)
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartDays}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="shortDate" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="proteinG" name="Protein (g)" stroke="#4D86C5" strokeWidth={2} />
                  <Line type="monotone" dataKey="carbG" name="Carb (g)" stroke="#54A987" strokeWidth={2} />
                  <Line type="monotone" dataKey="fatG" name="Lipid (g)" stroke="#DDA649" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Average Macro Donut */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              Tỷ lệ phân bổ Macro trung bình (từ các ngày có ghi nhận)
            </h3>
            {!hasMacroDonutData ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-500 bg-[#F3F6F5] rounded-xl">
                Chưa đủ dữ liệu Macro để vẽ tỷ lệ trung bình (các món đã nhập thiếu thông tin Macro).
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={avgMacroDonut}
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {avgMacroDonut.map((e) => (
                        <Cell key={e.name} fill={e.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => `${v} kcal`} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Average Energy by Meal Chart */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-2">
              Năng lượng phân bổ trung bình theo từng bữa ăn (kcal)
            </h3>
            {report.mealDistributionAvg.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-xs text-slate-500 bg-[#F3F6F5] rounded-xl">
                Chưa có dữ liệu phân bổ theo bữa ăn.
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.mealDistributionAvg}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: number) => [`${val} kcal/ngày`, 'Trung bình']}
                    />
                    <Bar dataKey="avgKcal" name="TB năng lượng (kcal)" fill="#176B57" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
