import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  ExternalLink,
  Volume2,
  Sliders,
  AlertTriangle,
  CheckCircle2,
  Search,
  Wrench,
  Plus,
  Copy,
  Check,
  Database,
  Fuel,
  BatteryCharging,
  Disc,
  Boxes,
  Users,
  Zap,
  ShieldAlert,
  TrendingUp,
  Layers,
  ClipboardCheck,
  Briefcase,
  ArrowUpRight,
} from 'lucide-react';
import { voiceAgent } from '../utils/voiceAgent';
import {
  REV5_COST_REFERENCE,
  REV5_MASTER_FLEET,
  REV5_PLANT_CATALOG,
  REV5_SPEC_REVIEW,
  REV5_TECH_SPECS,
  REV5_DG_CHECK,
  REV5_MACHINE_LIFE,
  REV5_LIFE_NORMS,
  REV5_TROUBLESHOOTING,
} from '../data/pmAutomationRev5Catalog';
import {
  REV5_DEFAULT_SETUP,
  REV5_PROJECTS,
  REV5_BREAKDOWN_TYPES,
  REV5_ACTIVITIES,
  REV5_MACHINE_SUMMARY_BASELINE,
  REV5_INITIAL_SAMPLE_DAILY_LOGS,
  REV5_DAILY_DIESEL_BY_PROJECT,
  REV5_UNIT_COST_ACTIVITIES,
  REV5_DG_POWER_COST,
  REV5_PRODUCTIVITY_METRICS,
  REV5_CATEGORY_UTILIZATION,
  REV5_SITE_DEPLOYMENT,
  REV5_CATEGORY_MATRIX,
  REV5_TYRE_LIFE,
  REV5_BATTERY_NORMS,
  REV5_BATTERY_LIFE,
  REV5_SPARES_LIFE,
  REV5_OUTSIDE_REPAIR_INITIAL,
  REV5_HIRED_MACHINERY,
  REV5_MANPOWER_ROLES,
  REV5_POWER_SUPPLY_INITIAL,
  REV5_OPEN_ITEMS,
  REV5_COMPLETENESS_CHECKS,
  REV5_INTEGRATION_FIELD_MAP,
  REV5_DAX_MEASURES,
  REV5_ROLLOUT_STEPS,
  computeRev5LccRows,
  formatInr,
  formatInrCroreOrLakh,
  Rev5SetupConfig,
  Rev5DailyLogEntry,
  Rev5BatteryLifeUnit,
  Rev5OutsideRepairRow,
  Rev5OpenItem,
} from '../data/pmAutomationRev5Data';

interface PmAutomationRev5ViewProps {
  onOpenDiagnosticWithQuery?: (query: string, eqId?: string) => void;
  onNavigate?: (view: string) => void;
}

type MainTabId =
  | 'kpi-report'
  | 'daily-log'
  | 'fleet-catalog'
  | 'lcc-costing'
  | 'spares-tyre-battery'
  | 'troubleshooting'
  | 'ops-governance'
  | 'erp-powerbi';

const PDF_PUBLIC_URL = '/assets/aistudio/PM_Automation_System_Rev5__1___1__eda4a7d2.pdf';

export const PmAutomationRev5View: React.FC<PmAutomationRev5ViewProps> = ({
  onOpenDiagnosticWithQuery,
}) => {
  const [activeTab, setActiveTab] = useState<MainTabId>('kpi-report');
  const [setup, setSetup] = useState<Rev5SetupConfig>(REV5_DEFAULT_SETUP);
  const [showSetupDrawer, setShowSetupDrawer] = useState(false);

  // Project Filter for KPI & Report
  const [projectFilter, setProjectFilter] = useState<'ALL' | 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project'>('ALL');

  // Interactive Daily Log Entries (user-appended delta on top of baseline)
  const [addedLogs, setAddedLogs] = useState<Rev5DailyLogEntry[]>([]);
  const [logSearch, setLogSearch] = useState('');
  const [newLogForm, setNewLogForm] = useState({
    date: '2026-11-28',
    project: 'NHAI-Road' as 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project',
    assetId: 'M009',
    unitNumber: 'U-01',
    activity: 'Earthwork Loading',
    startMeter: 4935,
    endMeter: 4947,
    bdHrs: 0,
    bdType: '-',
    dieselL: 168,
    lubeCostRs: 420,
    sparesCostRs: 0,
    outputQty: 1250,
    outputUnit: 'Cum',
    remarks: '',
  });

  // Sub-tabs
  const [fleetSubTab, setFleetSubTab] = useState<'master' | 'catalog' | 'tech-dg' | 'deployment' | 'spec-review'>('master');
  const [fleetSearch, setFleetSearch] = useState('');
  const [fleetStatusFilter, setFleetStatusFilter] = useState<'ALL' | 'Active' | 'To confirm'>('ALL');
  const [dgCustomKva, setDgCustomKva] = useState<number>(250);

  // LCC State
  const [lccOverrides, setLccOverrides] = useState<Record<string, number | null>>({});
  const [includeOperatorInLcc, setIncludeOperatorInLcc] = useState(false);
  const [lccSearch, setLccSearch] = useState('');
  const [costRefSearch, setCostRefSearch] = useState('');

  // Spares, Tyre, Battery State
  const [assetLifeSubTab, setAssetLifeSubTab] = useState<'battery' | 'spares' | 'tyre' | 'machine' | 'norms'>('battery');
  const [batteryUnits, setBatteryUnits] = useState<Rev5BatteryLifeUnit[]>(REV5_BATTERY_LIFE);
  const [lifeNormSearch, setLifeNormSearch] = useState('');

  // Troubleshooting State
  const [faultSearch, setFaultSearch] = useState('');
  const [faultCategory, setFaultCategory] = useState('ALL');
  const [faultSeverity, setFaultSeverity] = useState<'ALL' | 'High' | 'Medium' | 'Low'>('ALL');

  // Ops & Governance State
  const [opsSubTab, setOpsSubTab] = useState<'hired' | 'manpower' | 'power' | 'outside-repair' | 'open-items'>('hired');
  const [manpowerData, setManpowerData] = useState(REV5_MANPOWER_ROLES);
  const [outsideRepairs, setOutsideRepairs] = useState<Rev5OutsideRepairRow[]>(REV5_OUTSIDE_REPAIR_INITIAL);
  const [repairForm, setRepairForm] = useState({
    date: '2026-11-28',
    project: 'Bridge-Project' as 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project',
    assetId: 'M012',
    repairJob: '',
    workshopVendor: '',
    spareCostRs: 18000,
    labourAndJobCostRs: 9500,
    downtimeHrs: 12,
  });
  const [openItems, setOpenItems] = useState<Rev5OpenItem[]>(REV5_OPEN_ITEMS);

  // Power BI Copy State
  const [copiedDaxId, setCopiedDaxId] = useState<number | null>(null);

  // Merge baseline summary rows with any user-added Daily_Log deltas and reactive diesel price
  const computedMachineRows = useMemo(() => {
    const rateMultiplier = setup.dieselRateRs / REV5_DEFAULT_SETUP.dieselRateRs;
    return REV5_MACHINE_SUMMARY_BASELINE.map((row) => {
      const matchingAdded = addedLogs.filter(
        (l) => l.project === row.project && l.assetId === row.assetId
      );
      const addRun = matchingAdded.reduce((acc, l) => acc + l.runHrsOrKm, 0);
      const addBd = matchingAdded.reduce((acc, l) => acc + l.bdHrs, 0);
      const addDiesel = matchingAdded.reduce((acc, l) => acc + l.dieselL, 0);
      const addLube = matchingAdded.reduce((acc, l) => acc + l.lubeCostRs, 0);
      const addSpares = matchingAdded.reduce((acc, l) => acc + l.sparesCostRs, 0);
      const addOutput = matchingAdded.reduce((acc, l) => acc + l.outputQty, 0);

      const runHrs = Number((row.runHrs + addRun).toFixed(1));
      const bdHrs = Number((row.bdHrs + addBd).toFixed(1));
      const dieselL = Math.round(row.dieselL + addDiesel);
      const dieselCostRs =
        rateMultiplier === 1 && addDiesel === 0
          ? row.dieselCostRs
          : Math.round(dieselL * setup.dieselRateRs);
      const lubeCostRs = Math.round(row.lubeCostRs + addLube);
      const sparesCostRs = Math.round(row.sparesCostRs + addSpares);
      const totalOpCostRs = dieselCostRs + lubeCostRs + sparesCostRs;
      const availabilityPct =
        row.availHrs > 0 ? Number((((row.availHrs - bdHrs) / row.availHrs) * 100).toFixed(1)) : 0;
      const utilizationPct =
        row.availHrs > 0 ? Number(((runHrs / row.availHrs) * 100).toFixed(1)) : 0;
      const actualLhr = runHrs > 0 ? Number((dieselL / runHrs).toFixed(2)) : 0;
      const dieselVariancePct =
        row.normLhr > 0 ? Number((((actualLhr - row.normLhr) / row.normLhr) * 100).toFixed(1)) : 0;

      let attentionFlag: typeof row.attentionFlag = row.attentionFlag;
      if (availabilityPct < 85) attentionFlag = 'High downtime';
      else if (row.normLhr > 0 && dieselVariancePct >= 20) attentionFlag = 'Diesel over norm';
      else if (utilizationPct < 30 && ['Crawler Crane', 'Gantry Crane', 'Girder Launcher'].includes(row.category)) {
        attentionFlag = 'Low util';
      }

      return {
        ...row,
        runHrs,
        bdHrs,
        dieselL,
        dieselCostRs,
        lubeCostRs,
        sparesCostRs,
        totalOpCostRs,
        costPerRunHrRs: runHrs > 0 ? Math.round(totalOpCostRs / runHrs) : 0,
        availabilityPct,
        utilizationPct,
        actualLhr,
        dieselVariancePct,
        productionQty: Math.round(row.productionQty + addOutput),
        attentionFlag,
      };
    });
  }, [addedLogs, setup.dieselRateRs]);

  const filteredMachineRows = useMemo(
    () =>
      projectFilter === 'ALL'
        ? computedMachineRows
        : computedMachineRows.filter((r) => r.project === projectFilter),
    [computedMachineRows, projectFilter]
  );

  const aggregateKPIs = useMemo(() => {
    const rows = filteredMachineRows;
    const runHrs = rows.reduce((s, r) => s + r.runHrs, 0);
    const bdHrs = rows.reduce((s, r) => s + r.bdHrs, 0);
    const availHrs = rows.reduce((s, r) => s + r.availHrs, 0);
    const dieselL = rows.reduce((s, r) => s + r.dieselL, 0);
    const dieselCostRs = rows.reduce((s, r) => s + r.dieselCostRs, 0);
    const lubeCostRs = rows.reduce((s, r) => s + r.lubeCostRs, 0);
    const sparesCostRs = rows.reduce((s, r) => s + r.sparesCostRs, 0);
    const totalOpCostRs = rows.reduce((s, r) => s + r.totalOpCostRs, 0);
    const availabilityPct = availHrs > 0 ? ((availHrs - bdHrs) / availHrs) * 100 : 0;
    const utilizationPct = availHrs > 0 ? (runHrs / availHrs) * 100 : 0;
    const costPerRunHrRs = runHrs > 0 ? totalOpCostRs / runHrs : 0;

    return {
      runHrs,
      bdHrs,
      availHrs,
      dieselL,
      dieselCostRs,
      lubeCostRs,
      sparesCostRs,
      totalOpCostRs,
      availabilityPct,
      utilizationPct,
      costPerRunHrRs,
    };
  }, [filteredMachineRows]);

  const projectComparisonRows = useMemo(() => {
    return (['NHAI-Road', 'Metro-Viaduct', 'Bridge-Project'] as const).map((proj) => {
      const rows = computedMachineRows.filter((r) => r.project === proj);
      const runHrs = rows.reduce((s, r) => s + r.runHrs, 0);
      const bdHrs = rows.reduce((s, r) => s + r.bdHrs, 0);
      const availHrs = rows.reduce((s, r) => s + r.availHrs, 0);
      const dieselL = rows.reduce((s, r) => s + r.dieselL, 0);
      const dieselCostRs = rows.reduce((s, r) => s + r.dieselCostRs, 0);
      const lubeCostRs = rows.reduce((s, r) => s + r.lubeCostRs, 0);
      const sparesCostRs = rows.reduce((s, r) => s + r.sparesCostRs, 0);
      const totalOpCostRs = rows.reduce((s, r) => s + r.totalOpCostRs, 0);
      const tons = rows
        .filter((r) => r.productionUnit === 'Ton')
        .reduce((s, r) => s + r.productionQty, 0);
      const cums = rows
        .filter((r) => r.productionUnit === 'Cum')
        .reduce((s, r) => s + r.productionQty, 0);

      return {
        project: proj,
        lines: rows.length,
        runHrs,
        bdHrs,
        availHrs,
        availabilityPct: availHrs > 0 ? ((availHrs - bdHrs) / availHrs) * 100 : 0,
        utilizationPct: availHrs > 0 ? (runHrs / availHrs) * 100 : 0,
        dieselL,
        dieselCostRs,
        lubeCostRs,
        sparesCostRs,
        totalOpCostRs,
        costPerRunHrRs: runHrs > 0 ? totalOpCostRs / runHrs : 0,
        tons,
        cums,
        costPerTonRs: tons > 0 ? totalOpCostRs / tons : 0,
        costPerCumRs: cums > 0 ? totalOpCostRs / cums : 0,
      };
    });
  }, [computedMachineRows]);

  const flaggedMachines = useMemo(
    () => computedMachineRows.filter((r) => r.attentionFlag !== 'Normal'),
    [computedMachineRows]
  );

  // LCC Computations
  const lccRows = useMemo(
    () => computeRev5LccRows(setup, lccOverrides, includeOperatorInLcc),
    [setup, lccOverrides, includeOperatorInLcc]
  );

  const lccPortfolioSummary = useMemo(() => {
    const priced = lccRows.filter((r) => r.activePurchaseRs > 0);
    const totalPurchaseRs = priced.reduce((s, r) => s + r.fleetCapitalRs, 0);
    const rentingCheaperCount = priced.filter((r) => r.verdict === 'Renting cheaper at this usage').length;
    const buyingCheaperCount = priced.filter((r) => r.verdict === 'Buying cheaper').length;
    const totalMonthlyOwnRs = priced.reduce((s, r) => s + r.monthlyDryOwnRs * r.qty, 0);
    return {
      totalPurchaseRs,
      rentingCheaperCount,
      buyingCheaperCount,
      totalMonthlyOwnRs,
    };
  }, [lccRows]);

  // Combined Daily Log table rows
  const allDailyLogs = useMemo(
    () => [...addedLogs, ...REV5_INITIAL_SAMPLE_DAILY_LOGS],
    [addedLogs]
  );

  // Attention summary counters matching Rev5 Page 5
  const batteryActionCounts = useMemo(() => {
    const replaceNow = batteryUnits.filter((b) => b.action === 'REPLACE NOW').length;
    const planReplace = batteryUnits.filter((b) => b.action === 'PLAN REPLACEMENT').length;
    const missingDate = batteryUnits.filter((b) => b.action === 'Install date needed').length;
    return { replaceNow, planReplace, missingDate, totalDue: replaceNow + planReplace };
  }, [batteryUnits]);

  const handleAddDailyLog = (e: React.FormEvent) => {
    e.preventDefault();
    const asset = REV5_MASTER_FLEET.find((m) => m.assetId === newLogForm.assetId);
    const runDelta = Math.max(0, Number((newLogForm.endMeter - newLogForm.startMeter).toFixed(1)));
    const entry: Rev5DailyLogEntry = {
      id: `DL-LIVE-${addedLogs.length + 1}`,
      date: newLogForm.date,
      project: newLogForm.project,
      assetId: newLogForm.assetId,
      machineDesc: asset?.description || newLogForm.assetId,
      unitNumber: newLogForm.unitNumber,
      activity: newLogForm.activity,
      startMeter: newLogForm.startMeter,
      endMeter: newLogForm.endMeter,
      runHrsOrKm: runDelta,
      bdHrs: Number(newLogForm.bdHrs),
      bdType: newLogForm.bdHrs > 0 ? newLogForm.bdType : '-',
      dieselL: Number(newLogForm.dieselL),
      lubeCostRs: Number(newLogForm.lubeCostRs),
      sparesCostRs: Number(newLogForm.sparesCostRs),
      outputQty: Number(newLogForm.outputQty),
      outputUnit: newLogForm.outputUnit,
      remarks: newLogForm.remarks || 'Logged live in P&M Automation Rev 5',
    };
    setAddedLogs((prev) => [entry, ...prev]);
    setNewLogForm((prev) => ({
      ...prev,
      startMeter: prev.endMeter,
      endMeter: prev.endMeter + 10,
      remarks: '',
    }));
  };

  const handleBatteryDateChange = (assetId: string, newDate: string) => {
    const refEnd = new Date(setup.periodEnd || '2026-11-28');
    setBatteryUnits((prev) =>
      prev.map((unit) => {
        if (unit.assetId !== assetId) return unit;
        if (!newDate) {
          return { ...unit, installDate: '', ageMonths: null, lifeUsedPct: null, action: 'Install date needed' };
        }
        const inst = new Date(newDate);
        const diffDays = Math.max(0, (refEnd.getTime() - inst.getTime()) / (1000 * 60 * 60 * 24));
        const ageMonths = Number((diffDays / 30.4375).toFixed(1));
        const lifeUsedPct = Number(((ageMonths / unit.normMonths) * 100).toFixed(1));
        let action: Rev5BatteryLifeUnit['action'] = 'OK';
        if (lifeUsedPct >= 100) action = 'REPLACE NOW';
        else if (lifeUsedPct >= 85) action = 'PLAN REPLACEMENT';
        return { ...unit, installDate: newDate, ageMonths, lifeUsedPct, action };
      })
    );
  };

  const handleSpeakExecutiveBrief = () => {
    voiceAgent.unlockAudio();
    const msg = `P and M Automation System Revision 5 Briefing. Across NHAI Road, Metro Viaduct, and Bridge Project over 28 days, fleet availability stands at ${aggregateKPIs.availabilityPct.toFixed(1)} percent, and fleet utilization is ${aggregateKPIs.utilizationPct.toFixed(1)} percent across ${aggregateKPIs.runHrs.toFixed(0)} running hours. Total diesel consumed is ${aggregateKPIs.dieselL.toLocaleString()} liters, and operating cost is ${(aggregateKPIs.totalOpCostRs / 10000000).toFixed(2)} crore rupees at ${Math.round(aggregateKPIs.costPerRunHrRs)} rupees per running hour. Attention is required on 7 flagged units: Metro Piling Rig M023 at 75.4 percent availability, Bridge Vibro Hammer M012 at 74 percent availability, and Bridge Excavator M009 running 24.4 percent above its 14 liters per hour diesel norm. On Life Cycle Cost, heavy dumpers M045 to M047 flag renting cheaper at 1.30 lakh monthly rent versus 1.36 lakh dry ownership cost.`;
    voiceAgent.speak(msg);
  };

  const handleCopyDax = (id: number, formula: string) => {
    navigator.clipboard?.writeText(formula);
    setCopiedDaxId(id);
    setTimeout(() => setCopiedDaxId(null), 1600);
  };

  const tabs: { id: MainTabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'kpi-report', label: 'KPI & Project Report', icon: TrendingUp },
    { id: 'daily-log', label: 'Daily Log & Productivity', icon: FileSpreadsheet },
    { id: 'fleet-catalog', label: 'Fleet (90) & Tech Specs', icon: Layers },
    { id: 'lcc-costing', label: 'LCC Own-vs-Rent (₹140.7 Cr)', icon: Sliders },
    { id: 'spares-tyre-battery', label: 'Spares, Tyre & Battery', icon: BatteryCharging },
    { id: 'troubleshooting', label: '80-Fault Troubleshooting', icon: Wrench },
    { id: 'ops-governance', label: 'Hired, Manpower & Open Items', icon: Users },
    { id: 'erp-powerbi', label: 'SAP, Power BI DAX & Nway', icon: Database },
  ];

  const distinctFaultTypes = useMemo(
    () => ['ALL', ...Array.from(new Set(REV5_TROUBLESHOOTING.map((t) => t.machineType)))],
    []
  );

  const filteredFaults = useMemo(
    () =>
      REV5_TROUBLESHOOTING.filter((t) => {
        const matchCat = faultCategory === 'ALL' || t.machineType === faultCategory;
        const matchSev = faultSeverity === 'ALL' || t.severity === faultSeverity;
        const q = faultSearch.toLowerCase();
        const matchSearch =
          !q ||
          t.machineType.toLowerCase().includes(q) ||
          t.symptom.toLowerCase().includes(q) ||
          t.probableCauses.toLowerCase().includes(q) ||
          t.relatedSpares.toLowerCase().includes(q);
        return matchCat && matchSev && matchSearch;
      }),
    [faultCategory, faultSeverity, faultSearch]
  );

  return (
    <div className="space-y-5 pb-14">
      {/* Header Control Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
                P&M AUTOMATION SYSTEM • REV 5
              </span>
              <span className="text-xs font-semibold text-slate-400">
                NHAI Road • Metro Viaduct • Bridge Project (230-Page Master Workbook)
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight">
              Fleet Economics, Daily Log, LCC & ERP Control Center
            </h1>
            <p className="text-xs text-slate-400">
              Live formula engine covering 90 grouped fleet assets, 120 catalog models, ₹140.71 Cr LCC, dual fuel norms, tyres, batteries, manpower & SAP/Power BI DAX.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => setShowSetupDrawer((v) => !v)}
              className="flex items-center space-x-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/60 hover:text-amber-300 transition-colors cursor-pointer"
            >
              <Sliders className="h-3.5 w-3.5 text-amber-400" />
              <span>Setup: ₹{setup.dieselRateRs}/L • {setup.periodDays}d</span>
            </button>

            <button
              onClick={handleSpeakExecutiveBrief}
              className="flex items-center space-x-1.5 rounded-lg border border-cyan-700/60 bg-cyan-950/40 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-900/50 transition-colors cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Voice Briefing</span>
            </button>

            <a
              href={PDF_PUBLIC_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center space-x-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open Rev 5 PDF</span>
            </a>

            <a
              href={PDF_PUBLIC_URL}
              download="PM_Automation_System_Rev5.pdf"
              className="flex items-center space-x-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition-colors"
              title="Download original 230-page Revision 5 workbook PDF"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Setup Assumptions Editable Panel */}
        {showSetupDrawer && (
          <div className="mt-4 pt-4 border-t border-slate-800 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 text-xs">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Diesel (₹/L)</label>
              <input
                type="number"
                step="0.5"
                value={setup.dieselRateRs}
                onChange={(e) => setSetup((s) => ({ ...s, dieselRateRs: Math.max(1, Number(e.target.value)) }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Period Days</label>
              <input
                type="number"
                value={setup.periodDays}
                onChange={(e) => setSetup((s) => ({ ...s, periodDays: Math.max(1, Number(e.target.value)) }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Avail Hrs/Day</label>
              <input
                type="number"
                value={setup.availHrsPerMachineDay}
                onChange={(e) => setSetup((s) => ({ ...s, availHrsPerMachineDay: Math.max(1, Number(e.target.value)) }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Interest (% p.a.)</label>
              <input
                type="number"
                step="0.5"
                value={setup.interestRatePct}
                onChange={(e) => setSetup((s) => ({ ...s, interestRatePct: Math.max(0, Number(e.target.value)) }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Insurance (% p.a.)</label>
              <input
                type="number"
                step="0.1"
                value={setup.insurancePct}
                onChange={(e) => setSetup((s) => ({ ...s, insurancePct: Math.max(0, Number(e.target.value)) }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Lube (% of Fuel)</label>
              <input
                type="number"
                value={setup.lubeFactorPct}
                onChange={(e) => setSetup((s) => ({ ...s, lubeFactorPct: Math.max(0, Number(e.target.value)) }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Power Factor</label>
              <input
                type="number"
                step="0.05"
                value={setup.powerFactor}
                onChange={(e) => setSetup((s) => ({ ...s, powerFactor: Math.min(1, Math.max(0.5, Number(e.target.value))) }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">DG L/kWh Rule</label>
              <input
                type="number"
                step="0.01"
                value={setup.dgFullLoadLPerKwh}
                onChange={(e) => setSetup((s) => ({ ...s, dgFullLoadLPerKwh: Math.max(0.1, Number(e.target.value)) }))}
                className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* Horizontal Tab Strip */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-3" role="tablist">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: KPI & PROJECT REPORT                                           */}
      {/* ===================================================================== */}
      {activeTab === 'kpi-report' && (
        <div className="space-y-6">
          {/* Project Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'NHAI-Road', 'Metro-Viaduct', 'Bridge-Project'] as const).map((proj) => (
                <button
                  key={proj}
                  onClick={() => setProjectFilter(proj)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                    projectFilter === proj
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                      : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {proj === 'ALL' ? 'All 3 Projects (24 Logged Lines)' : proj}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono text-slate-400">
              Period: {setup.periodStart} to {setup.periodEnd} ({setup.periodDays} Days)
              {addedLogs.length > 0 && (
                <span className="ml-2 text-emerald-400 font-bold">
                  • +{addedLogs.length} Live Log Entry
                </span>
              )}
            </span>
          </div>

          {/* 8 Headline KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Fleet Utilization %</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-amber-400">
                {aggregateKPIs.utilizationPct.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Run ÷ Available Hrs</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Fleet Availability %</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-emerald-400">
                {aggregateKPIs.availabilityPct.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Target ≥ 85.0% / 90.0%</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Total Run Hours</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-white">
                {aggregateKPIs.runHrs.toLocaleString('en-IN', { maximumFractionDigits: 1 })}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                of {aggregateKPIs.availHrs.toLocaleString('en-IN')} avail hrs
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Breakdown Hours</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-rose-400">
                {aggregateKPIs.bdHrs.toLocaleString('en-IN', { maximumFractionDigits: 1 })} h
              </div>
              <div className="mt-1 text-[11px] text-slate-500">340h on M023 + M012</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Diesel Used (L)</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-cyan-400">
                {aggregateKPIs.dieselL.toLocaleString('en-IN')} L
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {formatInrCroreOrLakh(aggregateKPIs.dieselCostRs)} @ ₹{setup.dieselRateRs}/L
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Lube + Spares Cost</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-slate-100">
                {formatInrCroreOrLakh(aggregateKPIs.lubeCostRs + aggregateKPIs.sparesCostRs)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Lube {formatInrCroreOrLakh(aggregateKPIs.lubeCostRs)} • Spares {formatInrCroreOrLakh(aggregateKPIs.sparesCostRs)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Total Operating Cost</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-white">
                {formatInrCroreOrLakh(aggregateKPIs.totalOpCostRs)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono">
                {formatInr(aggregateKPIs.totalOpCostRs)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Cost per Run Hour</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-amber-300">
                {formatInr(aggregateKPIs.costPerRunHrRs)}/hr
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Incl. HMP burner & spares</div>
            </div>
          </div>

          {/* Attention Counters Strip */}
          <div className="rounded-xl border border-amber-500/30 bg-slate-900 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" />
              <span>Management Attention Counters (Live Thresholds)</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="rounded-lg border border-rose-900/50 bg-rose-950/20 p-2.5">
                <div className="text-slate-400 text-[10px] uppercase">Machines Flagged</div>
                <div className="text-lg font-black font-mono text-rose-400">{flaggedMachines.length}</div>
                <div className="text-[10px] text-slate-400">Downtime / Util / Diesel</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                <div className="text-slate-400 text-[10px] uppercase">Spares REPLACE NOW</div>
                <div className="text-lg font-black font-mono text-emerald-400">0</div>
                <div className="text-[10px] text-slate-400">Plan Replace: 0 (12 items)</div>
              </div>
              <div
                onClick={() => setActiveTab('spares-tyre-battery')}
                className="rounded-lg border border-rose-900/50 bg-rose-950/20 p-2.5 cursor-pointer hover:border-rose-500/60"
              >
                <div className="text-slate-400 text-[10px] uppercase">Batteries Due</div>
                <div className="text-lg font-black font-mono text-rose-400">
                  {batteryActionCounts.totalDue}
                </div>
                <div className="text-[10px] text-amber-300">
                  {batteryActionCounts.replaceNow} NOW • {batteryActionCounts.planReplace} PLAN
                </div>
              </div>
              <div
                onClick={() => {
                  setActiveTab('ops-governance');
                  setOpsSubTab('hired');
                }}
                className="rounded-lg border border-amber-900/50 bg-amber-950/20 p-2.5 cursor-pointer hover:border-amber-500/60"
              >
                <div className="text-slate-400 text-[10px] uppercase">Hired Under-Utilised</div>
                <div className="text-lg font-black font-mono text-amber-400">2</div>
                <div className="text-[10px] text-slate-400">PnC 50.7% • 75T Crane 53.6%</div>
              </div>
              <div
                onClick={() => {
                  setActiveTab('ops-governance');
                  setOpsSubTab('open-items');
                }}
                className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 cursor-pointer hover:border-slate-600"
              >
                <div className="text-slate-400 text-[10px] uppercase">Open Data Items</div>
                <div className="text-lg font-black font-mono text-cyan-400">
                  {openItems.filter((i) => i.status === 'Open').length}
                </div>
                <div className="text-[10px] text-slate-400">of {openItems.length} governance tasks</div>
              </div>
              <div
                onClick={() => setActiveTab('lcc-costing')}
                className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 cursor-pointer hover:border-slate-600"
              >
                <div className="text-slate-400 text-[10px] uppercase">LCC Rent Cheaper</div>
                <div className="text-lg font-black font-mono text-amber-300">
                  {lccPortfolioSummary.rentingCheaperCount}
                </div>
                <div className="text-[10px] text-slate-400">Heavy Dumpers M045–M047</div>
              </div>
            </div>
          </div>

          {/* 4 Visual Charts Matching Rev5 Dashboard Page 5 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Chart 1: Operating Cost by Project */}
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Operating Cost by Project (Diesel + Lube + Spares)
                </h3>
                <span className="text-[11px] font-mono text-slate-400">INR Crores / Lakhs</span>
              </div>
              <div className="space-y-3">
                {projectComparisonRows.map((p) => {
                  const maxCost = Math.max(...projectComparisonRows.map((x) => x.totalOpCostRs), 1);
                  const pct = (p.totalOpCostRs / maxCost) * 100;
                  return (
                    <div key={p.project} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-200">{p.project}</span>
                        <span className="font-mono tabular-nums text-amber-300 font-bold">
                          {formatInrCroreOrLakh(p.totalOpCostRs)} ({formatInr(p.costPerRunHrRs)}/hr)
                        </span>
                      </div>
                      <div className="h-3 w-full rounded bg-slate-950 overflow-hidden border border-slate-800">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 2: Availability vs Utilization by Project */}
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Availability % vs Utilization % (Target 85% / 50%)
                </h3>
                <div className="flex items-center gap-3 text-[10px]">
                  <span className="flex items-center gap-1 text-emerald-400">
                    <span className="h-2 w-2 rounded-sm bg-emerald-500 inline-block" /> Avail %
                  </span>
                  <span className="flex items-center gap-1 text-cyan-400">
                    <span className="h-2 w-2 rounded-sm bg-cyan-500 inline-block" /> Util %
                  </span>
                </div>
              </div>
              <div className="space-y-3">
                {projectComparisonRows.map((p) => (
                  <div key={p.project} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-200">{p.project}</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        Avail <strong className="text-emerald-400">{p.availabilityPct.toFixed(1)}%</strong> • Util{' '}
                        <strong className="text-cyan-400">{p.utilizationPct.toFixed(1)}%</strong>
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="h-2 w-full rounded bg-slate-950 overflow-hidden">
                        <div className="h-full bg-emerald-500" style={{ width: `${p.availabilityPct}%` }} />
                      </div>
                      <div className="h-2 w-full rounded bg-slate-950 overflow-hidden">
                        <div className="h-full bg-cyan-500" style={{ width: `${p.utilizationPct}%` }} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Chart 3: Daily Diesel Trend (28 Days SVG Chart) */}
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  28-Day Daily Diesel Trend (Total: 5,32,331 L across NHAI, Metro & Bridge)
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  Peak Day 11: 20,090 L • Low Day 7: 17,165 L
                </span>
              </div>
              <div className="w-full overflow-x-auto">
                <svg viewBox="0 0 700 130" className="w-full min-w-[540px] h-36">
                  {REV5_DAILY_DIESEL_BY_PROJECT.map((d, idx) => {
                    const maxTotal = 21000;
                    const x = idx * 24 + 14;
                    const barH = (d.totalL / maxTotal) * 95;
                    const y = 105 - barH;
                    return (
                      <g key={d.day}>
                        <rect
                          x={x}
                          y={y}
                          width={16}
                          height={barH}
                          rx={2}
                          fill={d.day % 7 === 0 ? '#0ea5e9' : '#f59e0b'}
                          opacity={0.88}
                        >
                          <title>{`${d.date}: Total ${d.totalL.toLocaleString()} L (NHAI ${d.nhaiL.toLocaleString()} L, Metro ${d.metroL.toLocaleString()} L, Bridge ${d.bridgeL.toLocaleString()} L)`}</title>
                        </rect>
                        <text
                          x={x + 8}
                          y={120}
                          textAnchor="middle"
                          fontSize="8"
                          fill="#94a3b8"
                          fontFamily="monospace"
                        >
                          {d.day}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>

          {/* Side-by-Side Project Report Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Project Report — Side-by-Side Comparison ({setup.periodDays} Days)
              </h3>
              <span className="text-[11px] font-mono text-slate-400">24 Active Machine Lines</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2.5">Project</th>
                    <th className="px-3 py-2.5 text-right">Run Hrs</th>
                    <th className="px-3 py-2.5 text-right">BD Hrs</th>
                    <th className="px-3 py-2.5 text-right">Avail Hrs</th>
                    <th className="px-3 py-2.5 text-right">Avail %</th>
                    <th className="px-3 py-2.5 text-right">Util %</th>
                    <th className="px-3 py-2.5 text-right">Diesel (L)</th>
                    <th className="px-3 py-2.5 text-right">Spares (₹)</th>
                    <th className="px-3 py-2.5 text-right">Total Op Cost</th>
                    <th className="px-3 py-2.5 text-right">Cost/Hr</th>
                    <th className="px-3 py-2.5 text-right">Output (Ton / Cum)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                  {projectComparisonRows.map((p) => (
                    <tr key={p.project} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2.5 font-sans font-bold text-white">{p.project}</td>
                      <td className="px-3 py-2.5 text-right text-slate-200">{p.runHrs.toLocaleString('en-IN', { maximumFractionDigits: 1 })}</td>
                      <td className="px-3 py-2.5 text-right text-rose-400">{p.bdHrs.toFixed(1)}</td>
                      <td className="px-3 py-2.5 text-right text-slate-400">{p.availHrs.toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2.5 text-right text-emerald-400 font-bold">{p.availabilityPct.toFixed(1)}%</td>
                      <td className="px-3 py-2.5 text-right text-cyan-400 font-bold">{p.utilizationPct.toFixed(1)}%</td>
                      <td className="px-3 py-2.5 text-right text-slate-200">{p.dieselL.toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2.5 text-right text-slate-300">{formatInr(p.sparesCostRs)}</td>
                      <td className="px-3 py-2.5 text-right text-amber-300 font-bold">{formatInr(p.totalOpCostRs)}</td>
                      <td className="px-3 py-2.5 text-right text-white">{formatInr(p.costPerRunHrRs)}</td>
                      <td className="px-3 py-2.5 text-right text-slate-300 font-sans text-[11px]">
                        {p.tons > 0 ? `${p.tons.toLocaleString('en-IN')} Ton • ` : ''}
                        {p.cums.toLocaleString('en-IN')} Cum
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-950 font-bold text-white border-t-2 border-slate-700">
                    <td className="px-3 py-2.5 font-sans">FLEET TOTAL</td>
                    <td className="px-3 py-2.5 text-right">{aggregateKPIs.runHrs.toLocaleString('en-IN', { maximumFractionDigits: 1 })}</td>
                    <td className="px-3 py-2.5 text-right text-rose-400">{aggregateKPIs.bdHrs.toFixed(1)}</td>
                    <td className="px-3 py-2.5 text-right">{aggregateKPIs.availHrs.toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-400">{aggregateKPIs.availabilityPct.toFixed(1)}%</td>
                    <td className="px-3 py-2.5 text-right text-cyan-400">{aggregateKPIs.utilizationPct.toFixed(1)}%</td>
                    <td className="px-3 py-2.5 text-right">{aggregateKPIs.dieselL.toLocaleString('en-IN')}</td>
                    <td className="px-3 py-2.5 text-right">{formatInr(aggregateKPIs.sparesCostRs)}</td>
                    <td className="px-3 py-2.5 text-right text-amber-400">{formatInr(aggregateKPIs.totalOpCostRs)}</td>
                    <td className="px-3 py-2.5 text-right">{formatInr(aggregateKPIs.costPerRunHrRs)}</td>
                    <td className="px-3 py-2.5 text-right font-sans text-[11px]">1,61,104 Ton • 1,39,761 Cum</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 7 Flagged Machines Table */}
          <div className="rounded-xl border border-rose-900/50 bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-rose-300 flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-400" />
                <span>Machines Flagged for Immediate Action ({flaggedMachines.length})</span>
              </h3>
              <span className="text-[11px] text-slate-400">From Machine_Summary Variance Engine</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Project</th>
                    <th className="px-3 py-2">Machine</th>
                    <th className="px-3 py-2">Flag</th>
                    <th className="px-3 py-2 text-right">Avail %</th>
                    <th className="px-3 py-2 text-right">Util %</th>
                    <th className="px-3 py-2 text-right">Actual vs Norm</th>
                    <th className="px-3 py-2">Suggested First Action</th>
                    <th className="px-3 py-2 text-right">AI Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {flaggedMachines.map((m) => (
                    <tr key={m.lineId} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2.5 font-semibold text-slate-300">{m.project}</td>
                      <td className="px-3 py-2.5">
                        <span className="font-mono text-amber-400 font-bold mr-1.5">{m.assetId}</span>
                        <span className="text-white font-medium">{m.machineName}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            m.attentionFlag === 'High downtime' || m.attentionFlag === 'Diesel over norm'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          }`}
                        >
                          {m.attentionFlag}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-white">{m.availabilityPct.toFixed(1)}%</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-white">{m.utilizationPct.toFixed(1)}%</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-300">
                        {m.normLhr > 0 ? `${m.actualLhr} / ${m.normLhr} L/h (${m.dieselVariancePct > 0 ? '+' : ''}${m.dieselVariancePct}%)` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 max-w-xs">{m.suggestedAction}</td>
                      <td className="px-3 py-2.5 text-right">
                        {onOpenDiagnosticWithQuery && (
                          <button
                            onClick={() =>
                              onOpenDiagnosticWithQuery(
                                `${m.assetId} ${m.machineName} (${m.project}): ${m.attentionFlag}. ${m.suggestedAction}`,
                                m.assetId
                              )
                            }
                            className="inline-flex items-center space-x-1 rounded bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500 hover:text-slate-950 transition-colors cursor-pointer"
                          >
                            <span>Diagnose</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: DAILY LOG & LIVE CALCULATORS (UNIT COST & PRODUCTIVITY)       */}
      {/* ===================================================================== */}
      {activeTab === 'daily-log' && (
        <div className="space-y-6">
          {/* Interactive Single Entry Daily_Log Form */}
          <form onSubmit={handleAddDailyLog} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Daily_Log Entry (1 Sheet for All 3 Projects — Updates KPI & Machine Summary Live)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Enter opening/closing HMR or KMR, breakdown type, diesel L, and production qty.
                </p>
              </div>
              <span className="text-xs font-mono text-emerald-400">
                {allDailyLogs.length} Active Ledger Rows Displayed
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Date</label>
                <input
                  type="date"
                  value={newLogForm.date}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Project</label>
                <select
                  value={newLogForm.project}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, project: e.target.value as any }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                >
                  {REV5_PROJECTS.map((p) => (
                    <option key={p.code} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Machine ID</label>
                <select
                  value={newLogForm.assetId}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, assetId: e.target.value }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono"
                >
                  {REV5_MASTER_FLEET.filter((m) => m.status === 'Active').map((m) => (
                    <option key={m.assetId} value={m.assetId}>
                      {m.assetId} - {m.category}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Activity</label>
                <select
                  value={newLogForm.activity}
                  onChange={(e) => {
                    const found = REV5_ACTIVITIES.find((a) => a.activity === e.target.value);
                    setNewLogForm((f) => ({
                      ...f,
                      activity: e.target.value,
                      outputUnit: found?.unit || '-',
                    }));
                  }}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                >
                  {REV5_ACTIVITIES.map((a) => (
                    <option key={a.activity} value={a.activity}>
                      {a.activity} ({a.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Start HMR/KM</label>
                <input
                  type="number"
                  step="0.1"
                  value={newLogForm.startMeter}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, startMeter: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">End HMR/KM</label>
                <input
                  type="number"
                  step="0.1"
                  value={newLogForm.endMeter}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, endMeter: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">BD Hrs</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={newLogForm.bdHrs}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, bdHrs: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">BD Type</label>
                <select
                  value={newLogForm.bdType}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, bdType: e.target.value }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                >
                  <option value="-">- (None)</option>
                  {REV5_BREAKDOWN_TYPES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Diesel (L)</label>
                <input
                  type="number"
                  min={0}
                  value={newLogForm.dieselL}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, dieselL: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Spares (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={newLogForm.sparesCostRs}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, sparesCostRs: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Output ({newLogForm.outputUnit})
                </label>
                <input
                  type="number"
                  min={0}
                  value={newLogForm.outputQty}
                  onChange={(e) => setNewLogForm((f) => ({ ...f, outputQty: Number(e.target.value) }))}
                  className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white font-mono"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full flex items-center justify-center space-x-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Post Daily Log</span>
                </button>
              </div>
            </div>
          </form>

          {/* Unit Cost & DG Power Allocation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Unit Cost by Activity (₹ / Ton, ₹ / Cum, ₹ / Rm)
                </h3>
                <span className="text-[11px] font-mono text-slate-400">HMP + WMM + Batching + Field</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Activity</th>
                      <th className="px-3 py-2 text-right">Output</th>
                      <th className="px-3 py-2 text-right">Diesel (L)</th>
                      <th className="px-3 py-2 text-right">L / Unit</th>
                      <th className="px-3 py-2 text-right">Total Cost</th>
                      <th className="px-3 py-2 text-right">₹ / Unit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                    {REV5_UNIT_COST_ACTIVITIES.map((u) => (
                      <tr key={u.activity} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-sans font-semibold text-white">
                          {u.activity}
                          <span className="block text-[10px] font-normal text-slate-400">{u.notes}</span>
                        </td>
                        <td className="px-3 py-2 text-right text-slate-200">
                          {u.outputQty.toLocaleString('en-IN')} {u.unit}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-300">{u.dieselL.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right text-cyan-300">{u.fuelPerUnitL.toFixed(2)}</td>
                        <td className="px-3 py-2 text-right text-slate-200">{formatInr(u.totalCostRs)}</td>
                        <td className="px-3 py-2 text-right text-amber-300 font-bold">
                          ₹{u.costPerUnitRs.toFixed(2)}/{u.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  DG Power Cost Allocation per Project Unit
                </h3>
              </div>
              <div className="p-4 space-y-3">
                {REV5_DG_POWER_COST.map((dg) => (
                  <div
                    key={dg.project}
                    className={`rounded-lg border p-3 ${
                      dg.project === 'Grand Total'
                        ? 'border-amber-500/40 bg-amber-950/10'
                        : 'border-slate-800 bg-slate-950'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{dg.project}</span>
                      <span className="font-mono font-bold text-amber-300">{formatInr(dg.dgCostRs)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>{dg.dgRunHrs.toLocaleString()} hrs • {dg.dgDieselL.toLocaleString()} L</span>
                      <span>
                        {dg.costPerUnitRs > 0
                          ? `₹${dg.costPerUnitRs.toFixed(2)} (${dg.outputBasis})`
                          : dg.outputBasis}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 15 Productivity Metrics */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Physical Productivity Rates Across Fleet (15 Workbook KPIs)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {REV5_PRODUCTIVITY_METRICS.map((pm) => (
                <div key={pm.metric} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{pm.metric}</span>
                    <span className="text-[10px] font-mono text-cyan-400">{pm.project}</span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-lg font-black font-mono tabular-nums text-amber-400">
                      {pm.value.toFixed(2)} <span className="text-xs font-semibold text-slate-400">{pm.unit}</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">{pm.totalOutput} / {pm.totalHrs}</span>
                  </div>
                  <div className="mt-1 text-[10px] text-slate-500">{pm.benchmark}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Category Utilization Summary + Daily Log Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Recent & Live Daily_Log Entries
              </h3>
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter by ID, activity, project..."
                  className="w-full rounded border border-slate-700 bg-slate-950 pl-8 pr-2.5 py-1 text-xs text-white"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Project</th>
                    <th className="px-3 py-2">Machine ID & Desc</th>
                    <th className="px-3 py-2">Activity</th>
                    <th className="px-3 py-2 text-right">Start → End</th>
                    <th className="px-3 py-2 text-right">Run</th>
                    <th className="px-3 py-2 text-right">BD</th>
                    <th className="px-3 py-2 text-right">Diesel (L)</th>
                    <th className="px-3 py-2 text-right">Output</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                  {allDailyLogs
                    .filter((l) => {
                      const q = logSearch.toLowerCase();
                      return (
                        !q ||
                        l.assetId.toLowerCase().includes(q) ||
                        l.project.toLowerCase().includes(q) ||
                        l.activity.toLowerCase().includes(q) ||
                        l.machineDesc.toLowerCase().includes(q)
                      );
                    })
                    .map((l) => (
                      <tr key={l.id} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 text-slate-300">{l.date}</td>
                        <td className="px-3 py-2 font-sans text-slate-200">{l.project}</td>
                        <td className="px-3 py-2 font-sans">
                          <span className="font-mono font-bold text-amber-400 mr-1.5">{l.assetId}</span>
                          <span className="text-white">{l.machineDesc}</span>
                        </td>
                        <td className="px-3 py-2 font-sans text-cyan-300">{l.activity}</td>
                        <td className="px-3 py-2 text-right text-slate-400">
                          {l.startMeter} → {l.endMeter}
                        </td>
                        <td className="px-3 py-2 text-right text-emerald-400 font-bold">{l.runHrsOrKm}</td>
                        <td className="px-3 py-2 text-right text-rose-400">{l.bdHrs > 0 ? `${l.bdHrs} (${l.bdType})` : '0'}</td>
                        <td className="px-3 py-2 text-right text-slate-200">{l.dieselL.toLocaleString('en-IN')}</td>
                        <td className="px-3 py-2 text-right text-white font-bold">
                          {l.outputQty.toLocaleString('en-IN')} {l.outputUnit}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Category-Wise Utilization & Operating Cost (18 Categories)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2 text-right">Units</th>
                    <th className="px-3 py-2 text-right">Run Hrs</th>
                    <th className="px-3 py-2 text-right">BD Hrs</th>
                    <th className="px-3 py-2 text-right">Avail %</th>
                    <th className="px-3 py-2 text-right">Util %</th>
                    <th className="px-3 py-2 text-right">Diesel (L)</th>
                    <th className="px-3 py-2 text-right">Op Cost (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                  {REV5_CATEGORY_UTILIZATION.map((c) => (
                    <tr key={c.category} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-sans font-semibold text-white">{c.category}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{c.units}</td>
                      <td className="px-3 py-2 text-right text-slate-200">{c.runHrs.toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2 text-right text-rose-400">{c.bdHrs}</td>
                      <td className="px-3 py-2 text-right text-emerald-400">{c.availabilityPct.toFixed(1)}%</td>
                      <td className="px-3 py-2 text-right text-cyan-400">{c.utilizationPct.toFixed(1)}%</td>
                      <td className="px-3 py-2 text-right text-slate-300">{c.dieselL.toLocaleString('en-IN')}</td>
                      <td className="px-3 py-2 text-right text-amber-300 font-bold">{formatInr(c.totalOpCostRs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: FLEET (90), CATALOG (120), TECH SPECS & SPEC REVIEW            */}
      {/* ===================================================================== */}
      {activeTab === 'fleet-catalog' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'master', label: 'Master_Fleet (90)' },
                { id: 'catalog', label: 'Plant_Catalog (120)' },
                { id: 'tech-dg', label: 'Tech Specs (30) & DG 0.26 L/kWh Check' },
                { id: 'deployment', label: 'Site Deployment (24) & Category Matrix (23)' },
                { id: 'spec-review', label: 'Spec Review (12 Discrepancies)' },
              ].map((st) => (
                <button
                  key={st.id}
                  onClick={() => setFleetSubTab(st.id as any)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    fleetSubTab === st.id
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                      : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
            {(fleetSubTab === 'master' || fleetSubTab === 'catalog') && (
              <div className="flex items-center gap-2">
                {fleetSubTab === 'master' && (
                  <select
                    value={fleetStatusFilter}
                    onChange={(e) => setFleetStatusFilter(e.target.value as any)}
                    className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="ALL">All Status (90)</option>
                    <option value="Active">Active (82)</option>
                    <option value="To confirm">To Confirm (M083–M090)</option>
                  </select>
                )}
                <div className="relative w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={fleetSearch}
                    onChange={(e) => setFleetSearch(e.target.value)}
                    placeholder="Search ID, machine, make, cost key..."
                    className="w-full rounded border border-slate-700 bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {fleetSubTab === 'master' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="overflow-x-auto max-h-[620px]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2.5">Asset ID</th>
                      <th className="px-3 py-2.5">Description</th>
                      <th className="px-3 py-2.5">Category</th>
                      <th className="px-3 py-2.5">Meter</th>
                      <th className="px-3 py-2.5 text-right">Diesel Norm</th>
                      <th className="px-3 py-2.5 text-right">Qty</th>
                      <th className="px-3 py-2.5">Cost Key</th>
                      <th className="px-3 py-2.5">Status & Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {REV5_MASTER_FLEET.filter((m) => {
                      const matchSt = fleetStatusFilter === 'ALL' || m.status === fleetStatusFilter;
                      const q = fleetSearch.toLowerCase();
                      const matchQ =
                        !q ||
                        m.assetId.toLowerCase().includes(q) ||
                        m.description.toLowerCase().includes(q) ||
                        m.category.toLowerCase().includes(q) ||
                        m.costKey.toLowerCase().includes(q);
                      return matchSt && matchQ;
                    }).map((m) => (
                      <tr key={m.assetId} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-mono font-bold text-amber-400">{m.assetId}</td>
                        <td className="px-3 py-2 font-semibold text-white">{m.description}</td>
                        <td className="px-3 py-2 text-slate-300">{m.category}</td>
                        <td className="px-3 py-2 font-mono text-slate-400">{m.meterType}</td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-cyan-300">
                          {m.dieselNorm > 0 ? `${m.dieselNorm} ${m.normUnit}` : '-'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-white">
                          {m.qtyInFleet ?? '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px] text-slate-300">{m.costKey}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              m.status === 'Active'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {m.status}
                          </span>
                          {m.remarks && <span className="ml-2 text-[11px] text-slate-400">{m.remarks}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {fleetSubTab === 'catalog' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="overflow-x-auto max-h-[620px]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2.5">SL</th>
                      <th className="px-3 py-2.5">Code</th>
                      <th className="px-3 py-2.5">Machine</th>
                      <th className="px-3 py-2.5">Make</th>
                      <th className="px-3 py-2.5">Model</th>
                      <th className="px-3 py-2.5">Capacity</th>
                      <th className="px-3 py-2.5">Diesel L/hr</th>
                      <th className="px-3 py-2.5 text-right">Blank Fields</th>
                      <th className="px-3 py-2.5">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {REV5_PLANT_CATALOG.filter((c) => {
                      const q = fleetSearch.toLowerCase();
                      return (
                        !q ||
                        c.machine.toLowerCase().includes(q) ||
                        c.make.toLowerCase().includes(q) ||
                        c.model.toLowerCase().includes(q) ||
                        c.code.toLowerCase().includes(q)
                      );
                    }).map((c) => (
                      <tr key={c.sl} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-mono text-slate-400">{c.sl}</td>
                        <td className="px-3 py-2 font-mono text-amber-300">{c.code || '—'}</td>
                        <td className="px-3 py-2 font-semibold text-white">{c.machine}</td>
                        <td className="px-3 py-2 text-slate-300">{c.make || '—'}</td>
                        <td className="px-3 py-2 font-mono text-slate-300">{c.model || '—'}</td>
                        <td className="px-3 py-2 text-cyan-300">{c.capacity || '—'}</td>
                        <td className="px-3 py-2 font-mono text-slate-300">{c.dieselLhr || '—'}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              c.blankFields >= 4
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {c.blankFields}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-400 text-[11px]">{c.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {fleetSubTab === 'tech-dg' && (
            <div className="space-y-4">
              {/* Interactive DG Check */}
              <div className="rounded-xl border border-cyan-800/40 bg-slate-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      DG Set Load & Fuel Sanity Check (Formula: kW = kVA × {setup.powerFactor} PF • Full Load = kW × {setup.dgFullLoadLPerKwh} L/kWh)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Explains M039 Jakson 750 kVA: 600 kW full-load ≈ 156 L/hr vs 90 L/hr register norm (~58% load factor).
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-400">Quick kVA Calculator:</span>
                    <input
                      type="number"
                      value={dgCustomKva}
                      onChange={(e) => setDgCustomKva(Math.max(10, Number(e.target.value)))}
                      className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-white"
                    />
                    <span className="font-mono text-amber-300 font-bold">
                      → {(dgCustomKva * setup.powerFactor).toFixed(0)} kW • {(dgCustomKva * setup.powerFactor * setup.dgFullLoadLPerKwh).toFixed(1)} L/hr Full
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2">Asset</th>
                        <th className="px-3 py-2">Generator Set</th>
                        <th className="px-3 py-2 text-right">kVA</th>
                        <th className="px-3 py-2 text-right">Active kW ({setup.powerFactor} PF)</th>
                        <th className="px-3 py-2 text-right">Full-Load Est (L/hr)</th>
                        <th className="px-3 py-2 text-right">Register Norm</th>
                        <th className="px-3 py-2 text-right">Implied Load %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                      {REV5_DG_CHECK.map((d, idx) => {
                        const kw = d.kva * setup.powerFactor;
                        const fullLhr = kw * setup.dgFullLoadLPerKwh;
                        const impliedLoad = d.registerNormLhr ? (d.registerNormLhr / fullLhr) * 100 : null;
                        return (
                          <tr key={idx} className="hover:bg-slate-800/40">
                            <td className="px-3 py-2 text-amber-400 font-bold">{d.assetId}</td>
                            <td className="px-3 py-2 font-sans text-white">{d.generator}</td>
                            <td className="px-3 py-2 text-right text-slate-200">{d.kva}</td>
                            <td className="px-3 py-2 text-right text-slate-300">{kw.toFixed(1)}</td>
                            <td className="px-3 py-2 text-right text-cyan-300">{fullLhr.toFixed(1)}</td>
                            <td className="px-3 py-2 text-right text-white">{d.registerNormLhr ?? '—'}</td>
                            <td className="px-3 py-2 text-right text-amber-300 font-bold">
                              {impliedLoad !== null ? `${impliedLoad.toFixed(0)}%` : 'Catalog'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 30 Key Tech Specs */}
              <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Key Equipment Technical Specifications (30 Classes Including High-Rise)
                  </h3>
                </div>
                <div className="overflow-x-auto max-h-[520px]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2">Make & Model</th>
                        <th className="px-3 py-2">Capacity / Size</th>
                        <th className="px-3 py-2 text-right">Power</th>
                        <th className="px-3 py-2">Use & Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {REV5_TECH_SPECS.map((t, i) => (
                        <tr key={i} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-bold text-amber-300">{t.category}</td>
                          <td className="px-3 py-2 text-white">
                            {t.make} <span className="font-mono text-slate-400">{t.model}</span>
                          </td>
                          <td className="px-3 py-2 text-cyan-300">{t.capacityOrSize}</td>
                          <td className="px-3 py-2 text-right font-mono text-slate-300">
                            {t.powerKw ? `${t.powerKw} kW / ${t.powerHp} HP` : t.engineOrDrive || '—'}
                          </td>
                          <td className="px-3 py-2 text-slate-300">
                            {t.typicalUse}
                            {t.reviewNote && <span className="block text-[10px] text-amber-400">{t.reviewNote}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {fleetSubTab === 'deployment' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Site Deployment Schedule (24 Active Machine Lines)
                  </h3>
                </div>
                <div className="overflow-x-auto max-h-[540px]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2">Project</th>
                        <th className="px-3 py-2">Asset</th>
                        <th className="px-3 py-2 text-right">Units</th>
                        <th className="px-3 py-2">Work Front</th>
                        <th className="px-3 py-2">Site P&M</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {REV5_SITE_DEPLOYMENT.map((d) => (
                        <tr key={d.lineNo} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-semibold text-cyan-300">{d.project}</td>
                          <td className="px-3 py-2">
                            <span className="font-mono font-bold text-amber-400 mr-1.5">{d.assetId}</span>
                            <span className="text-white">{d.description}</span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-white">{d.unitsAllocated}</td>
                          <td className="px-3 py-2 text-slate-300">{d.workFront}</td>
                          <td className="px-3 py-2 text-slate-400">{d.siteEngineer}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Fleet Category Allocation Matrix (23 Categories)
                  </h3>
                </div>
                <div className="overflow-x-auto max-h-[540px]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2 text-right">NHAI</th>
                        <th className="px-3 py-2 text-right">Metro</th>
                        <th className="px-3 py-2 text-right">Bridge</th>
                        <th className="px-3 py-2 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                      {REV5_CATEGORY_MATRIX.map((c) => (
                        <tr key={c.category} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-sans text-white font-medium">{c.category}</td>
                          <td className="px-3 py-2 text-right text-slate-300">{c.nhai}</td>
                          <td className="px-3 py-2 text-right text-slate-300">{c.metro}</td>
                          <td className="px-3 py-2 text-right text-slate-300">{c.bridge}</td>
                          <td className="px-3 py-2 text-right text-amber-300 font-bold">{c.total}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {fleetSubTab === 'spec-review' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Spec_Review — 12 Discrepancies Caught Between Summary Doc, Register & OEM
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">In Your Summary Document</th>
                      <th className="px-3 py-2">What Master_Fleet / OEM Shows</th>
                      <th className="px-3 py-2">Suggested Engineering Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {REV5_SPEC_REVIEW.map((sr) => (
                      <tr key={sr.id} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2.5 font-mono text-amber-400 font-bold">{sr.id}</td>
                        <td className="px-3 py-2.5 text-white font-medium">{sr.inYourDocument}</td>
                        <td className="px-3 py-2.5 text-slate-300">{sr.whatRegisterShows}</td>
                        <td className="px-3 py-2.5 text-emerald-300">{sr.suggestedAction}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: LCC OWN-VS-RENT & 58-KEY COST REFERENCE                        */}
      {/* ===================================================================== */}
      {activeTab === 'lcc-costing' && (
        <div className="space-y-6">
          {/* Portfolio Summary & Controls */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Priced Fleet Capital Value</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-amber-400">
                {formatInrCroreOrLakh(lccPortfolioSummary.totalPurchaseRs)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Baseline ₹140.71 Cr (Excl. Launchers)</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Monthly Portfolio Dry Own Cost</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-white">
                {formatInrCroreOrLakh(lccPortfolioSummary.totalMonthlyOwnRs)}/mo
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Depr + {setup.interestRatePct}% Int + {setup.insurancePct}% Ins + R&M
              </div>
            </div>
            <div className="rounded-xl border border-rose-900/50 bg-rose-950/20 p-4">
              <div className="text-[11px] font-semibold uppercase text-rose-300">Renting Cheaper Flagged</div>
              <div className="mt-1.5 text-2xl font-black font-mono tabular-nums text-rose-400">
                {lccPortfolioSummary.rentingCheaperCount} Asset Groups
              </div>
              <div className="mt-1 text-[11px] text-slate-400">M045–M047 Tippers (₹1.36L Own vs ₹1.30L Rent)</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col justify-between">
              <label className="flex items-center space-x-2 text-xs font-semibold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeOperatorInLcc}
                  onChange={(e) => setIncludeOperatorInLcc(e.target.checked)}
                  className="rounded border-slate-600 bg-slate-950 text-amber-500"
                />
                <span>Include Operator Salary in Own vs Rent</span>
              </label>
              <button
                onClick={() => setLccOverrides({})}
                className="mt-2 rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Reset Purchase Overrides
              </button>
            </div>
          </div>

          {/* Interactive LCC Table */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Life-Cycle Cost (LCC) Own vs. Rent Analysis (Active Fleet Groups)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Edit any unit&apos;s Purchase Override (₹) to test CAPEX vs Rental break-even live.
                </p>
              </div>
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={lccSearch}
                  onChange={(e) => setLccSearch(e.target.value)}
                  placeholder="Filter LCC assets..."
                  className="w-full rounded border border-slate-700 bg-slate-950 pl-8 pr-2.5 py-1 text-xs text-white"
                />
              </div>
            </div>
            <div className="overflow-x-auto max-h-[540px]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Asset</th>
                    <th className="px-3 py-2">Machine Description</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Unit Price (₹)</th>
                    <th className="px-3 py-2 text-right">Override (₹)</th>
                    <th className="px-3 py-2 text-right">Fleet Cap (₹)</th>
                    <th className="px-3 py-2 text-right">Dry Own / Mo</th>
                    <th className="px-3 py-2 text-right">Dry Rent / Mo</th>
                    <th className="px-3 py-2">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                  {lccRows
                    .filter((r) => {
                      const q = lccSearch.toLowerCase();
                      return (
                        !q ||
                        r.assetId.toLowerCase().includes(q) ||
                        r.description.toLowerCase().includes(q) ||
                        r.costKey.toLowerCase().includes(q)
                      );
                    })
                    .map((r) => (
                      <tr
                        key={r.assetId}
                        className={`hover:bg-slate-800/40 ${
                          r.verdict === 'Renting cheaper at this usage' ? 'bg-rose-950/15' : ''
                        }`}
                      >
                        <td className="px-3 py-2 font-bold text-amber-400">{r.assetId}</td>
                        <td className="px-3 py-2 font-sans text-white">
                          {r.description}
                          {r.note && <span className="block text-[10px] text-slate-400">{r.note}</span>}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-300">{r.qty}</td>
                        <td className="px-3 py-2 text-right text-slate-200">{formatInr(r.purchaseMidUnitRs)}</td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            placeholder="Mid"
                            value={lccOverrides[r.assetId] ?? ''}
                            onChange={(e) =>
                              setLccOverrides((prev) => ({
                                ...prev,
                                [r.assetId]: e.target.value ? Number(e.target.value) : null,
                              }))
                            }
                            className="w-24 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-right text-xs text-cyan-300"
                          />
                        </td>
                        <td className="px-3 py-2 text-right text-slate-200">{formatInrCroreOrLakh(r.fleetCapitalRs)}</td>
                        <td className="px-3 py-2 text-right text-white font-bold">{formatInr(r.monthlyDryOwnRs)}</td>
                        <td className="px-3 py-2 text-right text-slate-300">
                          {r.monthlyDryRentRs > 0 ? formatInr(r.monthlyDryRentRs) : '—'}
                        </td>
                        <td className="px-3 py-2 font-sans">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                              r.verdict === 'Renting cheaper at this usage'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                : r.verdict === 'Buying cheaper'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {r.verdict}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 58-Key Cost Reference */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                Cost_Reference Benchmarks (58 Standard Classes — Purchase, Rent, Residual %, R&M %)
              </h3>
              <div className="relative w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={costRefSearch}
                  onChange={(e) => setCostRefSearch(e.target.value)}
                  placeholder="Search cost key or machine..."
                  className="w-full rounded border border-slate-700 bg-slate-950 pl-8 pr-2.5 py-1 text-xs text-white"
                />
              </div>
            </div>
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Cost Key</th>
                    <th className="px-3 py-2">Machine Class</th>
                    <th className="px-3 py-2 text-right">Purchase (Lakh)</th>
                    <th className="px-3 py-2 text-right">Rent/Mo (Lakh)</th>
                    <th className="px-3 py-2 text-right">Life (Yrs)</th>
                    <th className="px-3 py-2 text-right">Residual %</th>
                    <th className="px-3 py-2 text-right">R&M %</th>
                    <th className="px-3 py-2 text-right">Operator/Mo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                  {REV5_COST_REFERENCE.filter((c) => {
                    const q = costRefSearch.toLowerCase();
                    return !q || c.costKey.toLowerCase().includes(q) || c.machineClass.toLowerCase().includes(q);
                  }).map((c) => (
                    <tr key={c.costKey} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2 font-bold text-amber-300">{c.costKey}</td>
                      <td className="px-3 py-2 font-sans text-white">{c.machineClass}</td>
                      <td className="px-3 py-2 text-right text-slate-200">
                        {c.purchaseLowLakh}–{c.purchaseHighLakh} L
                      </td>
                      <td className="px-3 py-2 text-right text-cyan-300">
                        {c.rentLowLakh}–{c.rentHighLakh} L
                      </td>
                      <td className="px-3 py-2 text-right text-slate-300">{c.economicLifeYrs}</td>
                      <td className="px-3 py-2 text-right text-slate-300">{c.residualPct}%</td>
                      <td className="px-3 py-2 text-right text-slate-300">{c.rmPctOfPurchase}%</td>
                      <td className="px-3 py-2 text-right text-slate-300">
                        {c.operatorPerMonthRs > 0 ? formatInr(c.operatorPerMonthRs) : 'Excluded'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: SPARES, TYRE, BATTERY & MACHINE LIFE                           */}
      {/* ===================================================================== */}
      {activeTab === 'spares-tyre-battery' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'battery', label: 'Battery Life (16) & Norms (18)', icon: BatteryCharging },
              { id: 'spares', label: 'Spares Life & Store (₹5.10L)', icon: Boxes },
              { id: 'tyre', label: 'Tyre Life Norms (16)', icon: Disc },
              { id: 'machine', label: 'Machine Economic Life (28)', icon: Layers },
              { id: 'norms', label: 'Wear Part Life Norms (62)', icon: Wrench },
            ].map((st) => {
              const Icon = st.icon;
              return (
                <button
                  key={st.id}
                  onClick={() => setAssetLifeSubTab(st.id as any)}
                  className={`flex items-center space-x-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    assetLifeSubTab === st.id
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                      : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>

          {assetLifeSubTab === 'battery' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                      Battery_Life Tracker (16 Fleet Groups — Fill 8 Yellow Missing Dates Live)
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Flags ≥100% as REPLACE NOW and 85–99% as PLAN REPLACEMENT against {setup.periodEnd}.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-mono">
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-300 font-bold">
                      NOW: {batteryActionCounts.replaceNow}
                    </span>
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 text-amber-300 font-bold">
                      PLAN: {batteryActionCounts.planReplace}
                    </span>
                    <span className="rounded bg-yellow-500/20 px-2 py-0.5 text-yellow-300 font-bold">
                      NEED DATE: {batteryActionCounts.missingDate}
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2">Asset</th>
                        <th className="px-3 py-2">Machine</th>
                        <th className="px-3 py-2">Project</th>
                        <th className="px-3 py-2">Spec</th>
                        <th className="px-3 py-2">Install Date (Edit)</th>
                        <th className="px-3 py-2 text-right">Age (Mo)</th>
                        <th className="px-3 py-2 text-right">Norm</th>
                        <th className="px-3 py-2 text-right">Used %</th>
                        <th className="px-3 py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {batteryUnits.map((b) => (
                        <tr
                          key={b.assetId}
                          className={b.action === 'Install date needed' ? 'bg-yellow-950/15' : 'hover:bg-slate-800/40'}
                        >
                          <td className="px-3 py-2 font-mono font-bold text-amber-400">{b.assetId}</td>
                          <td className="px-3 py-2 text-white font-medium">{b.machineDesc}</td>
                          <td className="px-3 py-2 text-slate-300">{b.project}</td>
                          <td className="px-3 py-2 font-mono text-slate-400">{b.makeAndSpec}</td>
                          <td className="px-3 py-2">
                            <input
                              type="date"
                              value={b.installDate}
                              onChange={(e) => handleBatteryDateChange(b.assetId, e.target.value)}
                              className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-xs text-white"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-200">
                            {b.ageMonths !== null ? `${b.ageMonths}m` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-slate-400">{b.normMonths}m</td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-white">
                            {b.lifeUsedPct !== null ? `${b.lifeUsedPct}%` : '—'}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                b.action === 'REPLACE NOW'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                  : b.action === 'PLAN REPLACEMENT'
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                  : b.action === 'Install date needed'
                                  ? 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/40'
                                  : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              {b.action}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Battery Norms 18 Categories */}
              <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Battery_Norms Reference (18 Equipment Classes)
                  </h3>
                </div>
                <div className="overflow-x-auto max-h-[380px]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2">Equipment Class</th>
                        <th className="px-3 py-2">Voltage</th>
                        <th className="px-3 py-2">Capacity (Ah)</th>
                        <th className="px-3 py-2 text-right">Norm Range</th>
                        <th className="px-3 py-2 text-right">Default</th>
                        <th className="px-3 py-2">Site Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {REV5_BATTERY_NORMS.map((bn) => (
                        <tr key={bn.category} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-semibold text-white">{bn.category}</td>
                          <td className="px-3 py-2 font-mono text-cyan-300">{bn.voltageConfig}</td>
                          <td className="px-3 py-2 font-mono text-slate-300">{bn.ampHours}</td>
                          <td className="px-3 py-2 text-right font-mono text-slate-300">
                            {bn.normMonthsLow}–{bn.normMonthsHigh}m
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-amber-300">{bn.defaultNormMonths}m</td>
                          <td className="px-3 py-2 text-slate-400">{bn.notes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {assetLifeSubTab === 'spares' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Spares_Life — 12 Sample Critical Wear Parts
                </h3>
                <span className="text-xs font-mono font-bold text-emerald-400">
                  Total Stock Value: ₹5,10,000
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Part Name</th>
                      <th className="px-3 py-2">Asset</th>
                      <th className="px-3 py-2 text-right">Used / Norm</th>
                      <th className="px-3 py-2 text-right">Stock Qty</th>
                      <th className="px-3 py-2 text-right">Unit Cost</th>
                      <th className="px-3 py-2 text-right">Stock Value</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                    {REV5_SPARES_LIFE.map((sp) => {
                      const pct = ((sp.currentUsed / sp.lifeNorm) * 100).toFixed(0);
                      return (
                        <tr key={sp.id} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 text-amber-400 font-bold">{sp.id}</td>
                          <td className="px-3 py-2 font-sans text-white">{sp.partName}</td>
                          <td className="px-3 py-2 text-cyan-300">{sp.applicableAsset}</td>
                          <td className="px-3 py-2 text-right text-slate-200">
                            {sp.currentUsed}/{sp.lifeNorm} {sp.unit} ({pct}%)
                          </td>
                          <td className="px-3 py-2 text-right text-white">{sp.stockQty}</td>
                          <td className="px-3 py-2 text-right text-slate-300">{formatInr(sp.unitCostRs)}</td>
                          <td className="px-3 py-2 text-right text-emerald-400 font-bold">{formatInr(sp.stockValueRs)}</td>
                          <td className="px-3 py-2 font-sans">
                            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                              {sp.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {assetLifeSubTab === 'tyre' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Tyre_Life — 16 Equipment Tyre Norms, Retread & Discard Tread Limits
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Size</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2 text-right">OEM Life</th>
                      <th className="px-3 py-2">Retread Limit</th>
                      <th className="px-3 py-2 text-right">Discard NSD</th>
                      <th className="px-3 py-2">Site Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {REV5_TYRE_LIFE.map((t) => (
                      <tr key={t.category} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-semibold text-white">{t.category}</td>
                        <td className="px-3 py-2 font-mono text-amber-300">{t.typicalSize}</td>
                        <td className="px-3 py-2 text-slate-300">{t.plySteelRating}</td>
                        <td className="px-3 py-2 text-right font-mono text-cyan-300">
                          {t.oemLifeLow.toLocaleString()}–{t.oemLifeHigh.toLocaleString()} {t.unit}
                        </td>
                        <td className="px-3 py-2 text-slate-300">{t.retreadLimit}</td>
                        <td className="px-3 py-2 text-right font-mono text-rose-300">{t.discardTreadMm} mm</td>
                        <td className="px-3 py-2 text-slate-400">{t.notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {assetLifeSubTab === 'machine' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Machine_Life — 28 Asset Classes Economic Life & Engine Overhaul Intervals
                </h3>
              </div>
              <div className="overflow-x-auto max-h-[540px]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Machine Type</th>
                      <th className="px-3 py-2">Economic Life</th>
                      <th className="px-3 py-2">Typical Meter Life</th>
                      <th className="px-3 py-2">Major Overhaul</th>
                      <th className="px-3 py-2">Routine PM Cycle</th>
                      <th className="px-3 py-2">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {REV5_MACHINE_LIFE.map((m) => (
                      <tr key={m.machineType} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-bold text-white">{m.machineType}</td>
                        <td className="px-3 py-2 font-mono text-amber-300">{m.economicLifeYrs} yrs</td>
                        <td className="px-3 py-2 font-mono text-cyan-300">{m.typicalLifeHrsKm}</td>
                        <td className="px-3 py-2 text-slate-300">{m.engineMajorOverhaul}</td>
                        <td className="px-3 py-2 text-slate-300">{m.routinePmCycle}</td>
                        <td className="px-3 py-2 text-slate-400">{m.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {assetLifeSubTab === 'norms' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Life_Norms — 62 Major Components & Wear Parts
                </h3>
                <div className="relative w-64">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={lifeNormSearch}
                    onChange={(e) => setLifeNormSearch(e.target.value)}
                    placeholder="Search component or machine..."
                    className="w-full rounded border border-slate-700 bg-slate-950 pl-8 pr-2.5 py-1 text-xs text-white"
                  />
                </div>
              </div>
              <div className="overflow-x-auto max-h-[540px]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Machine Type</th>
                      <th className="px-3 py-2">Component</th>
                      <th className="px-3 py-2 text-right">Expected Life</th>
                      <th className="px-3 py-2">Replace Trigger Criteria</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {REV5_LIFE_NORMS.filter((ln) => {
                      const q = lifeNormSearch.toLowerCase();
                      return (
                        !q ||
                        ln.machineType.toLowerCase().includes(q) ||
                        ln.component.toLowerCase().includes(q)
                      );
                    }).map((ln, idx) => (
                      <tr key={idx} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-bold text-amber-300">{ln.machineType}</td>
                        <td className="px-3 py-2 text-white font-medium">{ln.component}</td>
                        <td className="px-3 py-2 text-right font-mono text-cyan-300">
                          {ln.lifeLow.toLocaleString()}–{ln.lifeHigh.toLocaleString()} {ln.unit}
                        </td>
                        <td className="px-3 py-2 text-slate-300">{ln.replaceWhen}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: 80-FAULT TROUBLESHOOTING & HIGH-RISE                           */}
      {/* ===================================================================== */}
      {activeTab === 'troubleshooting' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-rose-800/50 bg-rose-950/20 p-3.5 flex items-center space-x-3 text-xs text-rose-200">
            <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0" />
            <span>
              <strong>Safety Protocol (LOTO):</strong> Never bypass crane Load Moment Indicators (LMI), tower crane wind cutoff alarms, passenger hoist door/overspeed interlocks, or hydraulic relief valves. Always depressurize concrete pipelines and hydraulic tanks before cracking fittings.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={faultCategory}
                onChange={(e) => setFaultCategory(e.target.value)}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              >
                {distinctFaultTypes.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft === 'ALL' ? 'All Machine Types (80 Faults)' : ft}
                  </option>
                ))}
              </select>
              <select
                value={faultSeverity}
                onChange={(e) => setFaultSeverity(e.target.value as any)}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="ALL">All Severity</option>
                <option value="High">High Severity</option>
                <option value="Medium">Medium Severity</option>
                <option value="Low">Low Severity</option>
              </select>
            </div>
            <div className="relative w-72">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={faultSearch}
                onChange={(e) => setFaultSearch(e.target.value)}
                placeholder="Search symptom, spares, high-rise..."
                className="w-full rounded border border-slate-700 bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto max-h-[600px]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Machine & Symptom</th>
                    <th className="px-3 py-2">Probable Causes</th>
                    <th className="px-3 py-2">First Field Checks</th>
                    <th className="px-3 py-2">Corrective Action & Spares</th>
                    <th className="px-3 py-2 text-right">AI Assist</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredFaults.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-800/40 align-top">
                      <td className="px-3 py-2.5 font-mono text-slate-400">{f.id}</td>
                      <td className="px-3 py-2.5 min-w-[200px]">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-amber-300">{f.machineType}</span>
                          <span
                            className={`rounded px-1.5 py-0.2 text-[9px] font-black uppercase ${
                              f.severity === 'High'
                                ? 'bg-rose-500/20 text-rose-300'
                                : f.severity === 'Medium'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {f.severity}
                          </span>
                        </div>
                        <div className="font-semibold text-white mt-0.5">{f.symptom}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-300 max-w-xs">{f.probableCauses}</td>
                      <td className="px-3 py-2.5 text-cyan-200 max-w-xs">{f.firstChecks}</td>
                      <td className="px-3 py-2.5 text-slate-300 max-w-xs">
                        <div>{f.correctiveAction}</div>
                        <div className="mt-1 text-[10px] font-mono text-slate-400">
                          Spares: {f.relatedSpares}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {onOpenDiagnosticWithQuery && (
                          <button
                            onClick={() =>
                              onOpenDiagnosticWithQuery(
                                `${f.machineType}: ${f.symptom}. Probable causes: ${f.probableCauses}`,
                                ''
                              )
                            }
                            className="inline-flex items-center space-x-1 rounded bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500 hover:text-slate-950 cursor-pointer"
                          >
                            <span>Diagnose</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 7: OPS — HIRED, MANPOWER, POWER, OUTSIDE REPAIR, OPEN ITEMS       */}
      {/* ===================================================================== */}
      {activeTab === 'ops-governance' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'hired', label: 'Hired_Machinery (9 Units)', icon: Briefcase },
              { id: 'manpower', label: 'Manpower Roster (14 Roles × 3)', icon: Users },
              { id: 'power', label: 'Power_Supply (Grid + DG)', icon: Zap },
              { id: 'outside-repair', label: 'Outside_Repair Ledger', icon: Wrench },
              { id: 'open-items', label: 'Open Items (22) & Completeness', icon: ClipboardCheck },
            ].map((st) => {
              const Icon = st.icon;
              return (
                <button
                  key={st.id}
                  onClick={() => setOpsSubTab(st.id as any)}
                  className={`flex items-center space-x-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    opsSubTab === st.id
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                      : 'border border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>

          {opsSubTab === 'hired' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
                  <div className="text-slate-400 text-[10px] uppercase">Monthly Rent (9 Units)</div>
                  <div className="text-xl font-black font-mono text-white mt-1">₹18,70,000</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
                  <div className="text-slate-400 text-[10px] uppercase">Run / BD Hrs</div>
                  <div className="text-xl font-black font-mono text-cyan-300 mt-1">2,074 h / 114 BD</div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5">
                  <div className="text-slate-400 text-[10px] uppercase">Diesel + Rent Total</div>
                  <div className="text-xl font-black font-mono text-amber-300 mt-1">₹35,93,804</div>
                </div>
                <div className="rounded-xl border border-rose-900/50 bg-rose-950/20 p-3.5">
                  <div className="text-rose-300 text-[10px] uppercase">Avg Util / Flagged</div>
                  <div className="text-xl font-black font-mono text-rose-400 mt-1">71.2% (2 Flagged)</div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2">Project</th>
                        <th className="px-3 py-2">Vendor & Machine</th>
                        <th className="px-3 py-2 text-right">Rent/Mo</th>
                        <th className="px-3 py-2 text-right">Run Hrs</th>
                        <th className="px-3 py-2 text-right">Util %</th>
                        <th className="px-3 py-2 text-right">Diesel (L)</th>
                        <th className="px-3 py-2 text-right">Total Cost</th>
                        <th className="px-3 py-2 text-right">₹/Hr</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                      {REV5_HIRED_MACHINERY.map((h) => (
                        <tr key={h.id} className={h.flag === 'Under-utilised' ? 'bg-amber-950/15' : 'hover:bg-slate-800/40'}>
                          <td className="px-3 py-2 font-sans text-cyan-300">{h.project}</td>
                          <td className="px-3 py-2 font-sans">
                            <span className="font-bold text-white">{h.machineType}</span>
                            <span className="block text-[10px] text-slate-400">{h.vendorName}</span>
                          </td>
                          <td className="px-3 py-2 text-right text-slate-200">{formatInr(h.monthlyRentRs)}</td>
                          <td className="px-3 py-2 text-right text-white">{h.runHrs}</td>
                          <td className="px-3 py-2 text-right font-bold text-amber-300">{h.utilizationPct.toFixed(1)}%</td>
                          <td className="px-3 py-2 text-right text-slate-300">{h.dieselL.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2 text-right text-white font-bold">{formatInr(h.totalCostRs)}</td>
                          <td className="px-3 py-2 text-right text-slate-300">{formatInr(h.costPerHrRs)}</td>
                          <td className="px-3 py-2 font-sans">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                h.flag === 'Under-utilised'
                                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                  : 'bg-emerald-500/15 text-emerald-300'
                              }`}
                            >
                              {h.flag}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {opsSubTab === 'manpower' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Workshop & Operations Manpower Matrix (14 Roles × 3 Projects — Editable On-Site Headcount)
                </h3>
                <span className="text-xs font-mono text-amber-300 font-bold">
                  On-Site Total:{' '}
                  {manpowerData.reduce((s, r) => s + r.nhaiOnSite + r.metroOnSite + r.bridgeOnSite, 0)} /{' '}
                  {manpowerData.reduce((s, r) => s + r.nhaiReq + r.metroReq + r.bridgeReq, 0)} Required
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Dept</th>
                      <th className="px-3 py-2">Role</th>
                      <th className="px-3 py-2 text-right">NHAI (Req / Site)</th>
                      <th className="px-3 py-2 text-right">Metro (Req / Site)</th>
                      <th className="px-3 py-2 text-right">Bridge (Req / Site)</th>
                      <th className="px-3 py-2 text-right">Shortfall</th>
                      <th className="px-3 py-2 text-right">Monthly Payroll</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                    {manpowerData.map((m) => {
                      const req = m.nhaiReq + m.metroReq + m.bridgeReq;
                      const onSite = m.nhaiOnSite + m.metroOnSite + m.bridgeOnSite;
                      const gap = req - onSite;
                      return (
                        <tr key={m.id} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-sans text-cyan-300 font-semibold">{m.section}</td>
                          <td className="px-3 py-2 font-sans text-white">{m.role}</td>
                          <td className="px-3 py-2 text-right">
                            <span className="text-slate-400 mr-1">{m.nhaiReq} /</span>
                            <input
                              type="number"
                              min={0}
                              value={m.nhaiOnSite}
                              onChange={(e) =>
                                setManpowerData((prev) =>
                                  prev.map((x) => (x.id === m.id ? { ...x, nhaiOnSite: Number(e.target.value) } : x))
                                )
                              }
                              className="w-12 rounded border border-slate-700 bg-slate-950 px-1 text-right text-white"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <span className="text-slate-400 mr-1">{m.metroReq} /</span>
                            <input
                              type="number"
                              min={0}
                              value={m.metroOnSite}
                              onChange={(e) =>
                                setManpowerData((prev) =>
                                  prev.map((x) => (x.id === m.id ? { ...x, metroOnSite: Number(e.target.value) } : x))
                                )
                              }
                              className="w-12 rounded border border-slate-700 bg-slate-950 px-1 text-right text-white"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <span className="text-slate-400 mr-1">{m.bridgeReq} /</span>
                            <input
                              type="number"
                              min={0}
                              value={m.bridgeOnSite}
                              onChange={(e) =>
                                setManpowerData((prev) =>
                                  prev.map((x) => (x.id === m.id ? { ...x, bridgeOnSite: Number(e.target.value) } : x))
                                )
                              }
                              className="w-12 rounded border border-slate-700 bg-slate-950 px-1 text-right text-white"
                            />
                          </td>
                          <td className={`px-3 py-2 text-right font-bold ${gap > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                            {gap > 0 ? `-${gap}` : 'Full'}
                          </td>
                          <td className="px-3 py-2 text-right text-amber-300">{formatInr(onSite * m.monthlyWageRs)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {opsSubTab === 'power' && (
            <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Power_Supply — Grid Transformer vs DG Backup Cost Comparison
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Project</th>
                      <th className="px-3 py-2">Connected Plants</th>
                      <th className="px-3 py-2 text-right">Grid kWh</th>
                      <th className="px-3 py-2 text-right">Grid Bill (₹)</th>
                      <th className="px-3 py-2 text-right">DG Run Hrs</th>
                      <th className="px-3 py-2 text-right">DG Diesel (L)</th>
                      <th className="px-3 py-2 text-right">DG Fuel (₹)</th>
                      <th className="px-3 py-2 text-right">Combined Energy</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                    {REV5_POWER_SUPPLY_INITIAL.map((ps) => {
                      const gridCost = ps.gridKwh * ps.gridTariffRsPerKwh;
                      const dgFuelCost = ps.dgDieselL * setup.dieselRateRs;
                      return (
                        <tr key={ps.id} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2.5 font-sans font-bold text-white">{ps.project}</td>
                          <td className="px-3 py-2.5 font-sans text-slate-300">{ps.plantFed}</td>
                          <td className="px-3 py-2.5 text-right text-cyan-300">{ps.gridKwh.toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2.5 text-right text-slate-200">{formatInr(gridCost)}</td>
                          <td className="px-3 py-2.5 text-right text-slate-300">{ps.dgRunHrs} h</td>
                          <td className="px-3 py-2.5 text-right text-slate-200">{ps.dgDieselL.toLocaleString('en-IN')} L</td>
                          <td className="px-3 py-2.5 text-right text-amber-300">{formatInr(dgFuelCost)}</td>
                          <td className="px-3 py-2.5 text-right font-bold text-white">{formatInr(gridCost + dgFuelCost)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {opsSubTab === 'outside-repair' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!repairForm.repairJob || !repairForm.workshopVendor) return;
                  const asset = REV5_MASTER_FLEET.find((m) => m.assetId === repairForm.assetId);
                  setOutsideRepairs((prev) => [
                    {
                      id: `OR-2026-0${prev.length + 1}`,
                      date: repairForm.date,
                      project: repairForm.project,
                      assetId: repairForm.assetId,
                      machineDesc: asset?.description || repairForm.assetId,
                      repairJob: repairForm.repairJob,
                      workshopVendor: repairForm.workshopVendor,
                      spareCostRs: Number(repairForm.spareCostRs),
                      labourAndJobCostRs: Number(repairForm.labourAndJobCostRs),
                      totalBillRs: Number(repairForm.spareCostRs) + Number(repairForm.labourAndJobCostRs),
                      downtimeHrs: Number(repairForm.downtimeHrs),
                      status: 'Closed',
                    },
                    ...prev,
                  ]);
                  setRepairForm((f) => ({ ...f, repairJob: '', workshopVendor: '' }));
                }}
                className="rounded-xl border border-slate-800 bg-slate-900 p-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs"
              >
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Project</label>
                  <select
                    value={repairForm.project}
                    onChange={(e) => setRepairForm((f) => ({ ...f, project: e.target.value as any }))}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                  >
                    {REV5_PROJECTS.map((p) => (
                      <option key={p.code} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Asset</label>
                  <select
                    value={repairForm.assetId}
                    onChange={(e) => setRepairForm((f) => ({ ...f, assetId: e.target.value }))}
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-white"
                  >
                    {REV5_MASTER_FLEET.slice(0, 82).map((m) => (
                      <option key={m.assetId} value={m.assetId}>
                        {m.assetId}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Repair Job Description *</label>
                  <input
                    required
                    value={repairForm.repairJob}
                    onChange={(e) => setRepairForm((f) => ({ ...f, repairJob: e.target.value }))}
                    placeholder="e.g. Hydraulic cylinder hard chrome & honing"
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Workshop Vendor *</label>
                  <input
                    required
                    value={repairForm.workshopVendor}
                    onChange={(e) => setRepairForm((f) => ({ ...f, workshopVendor: e.target.value }))}
                    placeholder="Vendor name"
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Spares + Labour (₹)</label>
                  <input
                    type="number"
                    value={repairForm.spareCostRs + repairForm.labourAndJobCostRs}
                    onChange={(e) =>
                      setRepairForm((f) => ({
                        ...f,
                        spareCostRs: Math.round(Number(e.target.value) * 0.7),
                        labourAndJobCostRs: Math.round(Number(e.target.value) * 0.3),
                      }))
                    }
                    className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-white"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
                  >
                    + Add Repair
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Project & Asset</th>
                      <th className="px-3 py-2">Repair Scope & Vendor</th>
                      <th className="px-3 py-2 text-right">Spares</th>
                      <th className="px-3 py-2 text-right">Labour</th>
                      <th className="px-3 py-2 text-right">Total Bill</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 font-mono tabular-nums">
                    {outsideRepairs.map((or) => (
                      <tr key={or.id} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 text-amber-400 font-bold">{or.id}</td>
                        <td className="px-3 py-2 font-sans">
                          <span className="text-cyan-300 font-semibold">{or.project}</span>
                          <span className="block text-[11px] text-white">
                            {or.assetId} • {or.machineDesc}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-sans text-slate-300">
                          {or.repairJob}
                          <span className="block text-[10px] text-slate-500">{or.workshopVendor}</span>
                        </td>
                        <td className="px-3 py-2 text-right text-slate-300">{formatInr(or.spareCostRs)}</td>
                        <td className="px-3 py-2 text-right text-slate-300">{formatInr(or.labourAndJobCostRs)}</td>
                        <td className="px-3 py-2 text-right font-bold text-amber-300">{formatInr(or.totalBillRs)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {opsSubTab === 'open-items' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Section B: Live Data Completeness Checks
                </h3>
                <div className="space-y-3">
                  {REV5_COMPLETENESS_CHECKS.map((cc) => {
                    const pct = Math.round((cc.filled / cc.total) * 100);
                    return (
                      <div key={cc.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-200">{cc.label}</span>
                          <span className="font-mono text-amber-300 font-bold">
                            {cc.filled}/{cc.total} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded bg-slate-950 overflow-hidden">
                          <div
                            className={`h-full ${pct >= 90 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="text-[10px] text-slate-400">{cc.note}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Section A: 22 Open Workbook Governance Items
                  </h3>
                  <span className="text-xs font-mono text-emerald-400">
                    {openItems.filter((i) => i.status === 'Done').length} / {openItems.length} Closed
                  </span>
                </div>
                <div className="overflow-x-auto max-h-[540px]">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2">Sheet</th>
                        <th className="px-3 py-2">Open Item</th>
                        <th className="px-3 py-2">Owner</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {openItems.map((oi) => (
                        <tr key={oi.id} className="hover:bg-slate-800/40">
                          <td className="px-3 py-2 font-mono text-cyan-300">{oi.sheet}</td>
                          <td className="px-3 py-2">
                            <span className={oi.status === 'Done' ? 'line-through text-slate-500' : 'text-white font-medium'}>
                              {oi.item}
                            </span>
                            <span className="block text-[10px] text-slate-400">{oi.whyItMatters}</span>
                          </td>
                          <td className="px-3 py-2 text-slate-300 whitespace-nowrap">{oi.owner}</td>
                          <td className="px-3 py-2">
                            <button
                              onClick={() =>
                                setOpenItems((prev) =>
                                  prev.map((x) =>
                                    x.id === oi.id ? { ...x, status: x.status === 'Open' ? 'Done' : 'Open' } : x
                                  )
                                )
                              }
                              className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase cursor-pointer ${
                                oi.status === 'Done'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              }`}
                            >
                              {oi.status}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 8: SAP S/4HANA, POWER BI DAX & NWAY ERP                          */}
      {/* ===================================================================== */}
      {activeTab === 'erp-powerbi' && (
        <div className="space-y-6">
          {/* SAP S/4HANA & Nway Field Map */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                SAP S/4HANA Plant Maintenance & Nway Construction ERP Field Binding
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950 text-[10px] font-bold uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="px-3 py-2">Workbook Sheet</th>
                    <th className="px-3 py-2">SAP Tables / T-Codes</th>
                    <th className="px-3 py-2">Key Fields</th>
                    <th className="px-3 py-2">Nway ERP Module Mapping</th>
                    <th className="px-3 py-2">Cadence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {REV5_INTEGRATION_FIELD_MAP.map((m) => (
                    <tr key={m.sheetName} className="hover:bg-slate-800/40">
                      <td className="px-3 py-2.5 font-mono font-bold text-amber-300">{m.sheetName}</td>
                      <td className="px-3 py-2.5 font-mono text-cyan-300">{m.sapTableTcode}</td>
                      <td className="px-3 py-2.5 text-slate-300">{m.keyFields}</td>
                      <td className="px-3 py-2.5 text-slate-200">{m.nwayErpMapping}</td>
                      <td className="px-3 py-2.5 text-slate-400 whitespace-nowrap">{m.syncFrequency}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 11 Copyable Power BI DAX Measures */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                  Power BI Star Schema & 11 Ready-to-Paste DAX Measures
                </h3>
                <p className="text-[11px] text-slate-400">
                  Model: Fact_DailyLog ←→ Dim_Fleet (M001–M090) + Dim_Project (P1–P3) + Dim_Date + Dim_Activity
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {REV5_DAX_MEASURES.map((dax) => (
                <div key={dax.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-300">
                      {dax.id}. {dax.name}
                    </span>
                    <button
                      onClick={() => handleCopyDax(dax.id, dax.formula)}
                      className="flex items-center space-x-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-amber-500 hover:text-slate-950 transition-colors cursor-pointer"
                    >
                      {copiedDaxId === dax.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedDaxId === dax.id ? 'Copied' : 'Copy DAX'}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded bg-slate-900 p-2 font-mono text-[11px] text-cyan-300">
                    {dax.formula}
                  </pre>
                  <div className="text-[11px] text-slate-400">{dax.description}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 5-Step Automation Rollout */}
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              5-Step P&M Digital Automation Rollout Roadmap
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              {REV5_ROLLOUT_STEPS.map((st) => (
                <div key={st.step} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      STEP {st.step}
                    </span>
                    <span className="text-[10px] text-slate-400">{st.owner}</span>
                  </div>
                  <div className="text-xs font-bold text-white">{st.phase}</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{st.deliverable}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
