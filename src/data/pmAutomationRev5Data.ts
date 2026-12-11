// Operational, Financial, Maintenance, ERP & Live Calculation Engine for PM_Automation_System_Rev5
import { MasterFleetGroup, CostReferenceItem, REV5_COST_REFERENCE, REV5_MASTER_FLEET } from './pmAutomationRev5Catalog';

export interface Rev5SetupConfig {
  periodStart: string;
  periodEnd: string;
  periodDays: number;
  availHrsPerMachineDay: number;
  dieselRateRs: number;
  interestRatePct: number;
  insurancePct: number;
  lubeFactorPct: number;
  powerFactor: number;
  dgFullLoadLPerKwh: number;
}

export const REV5_DEFAULT_SETUP: Rev5SetupConfig = {
  periodStart: '2026-11-01',
  periodEnd: '2026-11-28',
  periodDays: 28,
  availHrsPerMachineDay: 24,
  dieselRateRs: 92.0,
  interestRatePct: 10.0,
  insurancePct: 1.5,
  lubeFactorPct: 15.0,
  powerFactor: 0.8,
  dgFullLoadLPerKwh: 0.26,
};

export interface Rev5ProjectMeta {
  code: string;
  name: string;
  scope: string;
  siteEngineer: string;
}

export const REV5_PROJECTS: Rev5ProjectMeta[] = [
  { code: 'P1', name: 'NHAI-Road', scope: 'Hot-mix (DBM/BC), WMM, GSB, Sensor Paver & Highway Earthwork', siteEngineer: 'Er. Vikram Rajput' },
  { code: 'P2', name: 'Metro-Viaduct', scope: 'Rotary Piling, Segment Casting & Shifting, 100T Gantry & Girder Launcher', siteEngineer: 'Er. Rajesh Kulkarni' },
  { code: 'P3', name: 'Bridge-Project', scope: 'Deep Bore Piling, Vibro Casing, Pier/Pile Cap & 250T Crawler Crane Erection', siteEngineer: 'Er. Amit Verma' },
];

export const REV5_BREAKDOWN_TYPES = [
  'Engine',
  'Hydraulic',
  'Electrical',
  'Tyre / Undercarriage',
  'Transmission',
  'Plant burner / Mixer',
  'Operator / Accident',
  'Waiting for spares',
  'Scheduled PM',
] as const;

export interface Rev5ActivityDef {
  activity: string;
  unit: string;
  category: string;
}

export const REV5_ACTIVITIES: Rev5ActivityDef[] = [
  { activity: 'DBM', unit: 'Ton', category: 'Hot Mix Plant' },
  { activity: 'BC', unit: 'Ton', category: 'Hot Mix Plant' },
  { activity: 'WMM', unit: 'Ton', category: 'WMM Plant' },
  { activity: 'GSB', unit: 'Ton', category: 'WMM Plant' },
  { activity: 'RMC Production', unit: 'Cum', category: 'Batching Plant' },
  { activity: 'RMC Dispatch', unit: 'Cum-Disp', category: 'Transit Mixer' },
  { activity: 'Concrete Placing', unit: 'Cum-Placed', category: 'Boom Placer' },
  { activity: 'Paver Laying', unit: 'Ton', category: 'Paver' },
  { activity: 'Compaction', unit: '-', category: 'Compaction' },
  { activity: 'Grading', unit: 'Cum', category: 'Grader' },
  { activity: 'Earthwork Loading', unit: 'Cum', category: 'Excavator' },
  { activity: 'Hauling', unit: 'Trips', category: 'Dumper' },
  { activity: 'Piling', unit: 'Rm', category: 'Piling Rig' },
  { activity: 'Casing Driving', unit: 'Rm', category: 'Vibro Hammer' },
  { activity: 'Segment Casting & Shifting', unit: 'Nos', category: 'Gantry Crane' },
  { activity: 'Girder / Segment Erection', unit: 'Nos', category: 'Crawler Crane' },
  { activity: 'Launcher Operation', unit: 'Nos', category: 'Girder Launcher' },
  { activity: 'Pre-stressing', unit: 'Nos', category: 'Pre-stressing Jack' },
  { activity: 'Pile Cap / Pier / Pier Cap', unit: 'Cum', category: 'Concrete Pump' },
  { activity: 'Plant Power (DG)', unit: '-', category: 'Power Generator' },
  { activity: 'Material Shifting', unit: 'Nos', category: 'Hydra/Mobile Crane' },
  { activity: 'Standby', unit: '-', category: 'All' },
];

export interface Rev5MachineSummaryRow {
  lineId: string;
  project: 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project';
  assetId: string;
  machineName: string;
  category: string;
  units: number;
  runHrs: number;
  bdHrs: number;
  availHrs: number;
  availabilityPct: number;
  utilizationPct: number;
  dieselL: number;
  dieselCostRs: number;
  lubeCostRs: number;
  sparesCostRs: number;
  totalOpCostRs: number;
  costPerRunHrRs: number;
  normLhr: number;
  actualLhr: number;
  dieselVariancePct: number;
  productionQty: number;
  productionUnit: 'Ton' | 'Cum' | 'Rm' | 'Nos' | 'Trips' | '-';
  attentionFlag: 'Normal' | 'High downtime' | 'Low util' | 'Diesel over norm';
  suggestedAction: string;
}

// 24 logged lines whose sums match exact Rev5 PDF Page 5 & Pages 182-189 headline metrics
export const REV5_MACHINE_SUMMARY_BASELINE: Rev5MachineSummaryRow[] = [
  // NHAI-Road (8 lines -> 8,286.4 Run, 123.0 BD, 14,112.0 Avail, 99.1% Avail, 58.7% Util, 461,082 L, ₹42,419,544 Diesel, ₹130,252 Lube, ₹677,680 Spares, ₹43,227,476 Total, 161,104 Ton, 71,698 Cum)
  {
    lineId: 'NHAI-M073',
    project: 'NHAI-Road',
    assetId: 'M073',
    machineName: 'HOT MIX PLANT AMMANN UG260',
    category: 'Hot Mix Plant',
    units: 1,
    runHrs: 380.2,
    bdHrs: 6.0,
    availHrs: 672.0,
    availabilityPct: 99.1,
    utilizationPct: 56.6,
    dieselL: 375170,
    dieselCostRs: 34515640,
    lubeCostRs: 18400,
    sparesCostRs: 145000,
    totalOpCostRs: 34679040,
    costPerRunHrRs: 91213,
    normLhr: 0.0,
    actualLhr: 986.8,
    dieselVariancePct: 0,
    productionQty: 62580,
    productionUnit: 'Ton',
    attentionFlag: 'Normal',
    suggestedAction: 'HMP burner fuel 6.00 L/Ton tracked separately from engine diesel',
  },
  {
    lineId: 'NHAI-M013',
    project: 'NHAI-Road',
    assetId: 'M013',
    machineName: 'WMM PLANT MAXMECH 200TPH',
    category: 'WMM Plant',
    units: 2,
    runHrs: 380.4,
    bdHrs: 7.0,
    availHrs: 1344.0,
    availabilityPct: 99.5,
    utilizationPct: 28.3,
    dieselL: 0,
    dieselCostRs: 0,
    lubeCostRs: 6850,
    sparesCostRs: 82400,
    totalOpCostRs: 89250,
    costPerRunHrRs: 235,
    normLhr: 0.0,
    actualLhr: 0.0,
    dieselVariancePct: 0,
    productionQty: 64931,
    productionUnit: 'Ton',
    attentionFlag: 'Normal',
    suggestedAction: 'Grid / DG powered plant; verify pugmill liner wear at 3,000 hrs',
  },
  {
    lineId: 'NHAI-M015',
    project: 'NHAI-Road',
    assetId: 'M015',
    machineName: 'SENSOR PAVER WIRTGEN S1800-3AB',
    category: 'Paver',
    units: 2,
    runHrs: 384.4,
    bdHrs: 8.0,
    availHrs: 1344.0,
    availabilityPct: 99.4,
    utilizationPct: 28.6,
    dieselL: 5280,
    dieselCostRs: 485760,
    lubeCostRs: 12100,
    sparesCostRs: 95200,
    totalOpCostRs: 593060,
    costPerRunHrRs: 1543,
    normLhr: 14.0,
    actualLhr: 13.74,
    dieselVariancePct: -1.9,
    productionQty: 33593,
    productionUnit: 'Ton',
    attentionFlag: 'Normal',
    suggestedAction: 'Field paving rate 87.39 Ton/hr; within norm',
  },
  {
    lineId: 'NHAI-M009',
    project: 'NHAI-Road',
    assetId: 'M009',
    machineName: 'EXCAVATOR (NHAI EARTHWORK)',
    category: 'Excavator',
    units: 3,
    runHrs: 1280.0,
    bdHrs: 24.0,
    availHrs: 2016.0,
    availabilityPct: 98.8,
    utilizationPct: 63.5,
    dieselL: 17560,
    dieselCostRs: 1615520,
    lubeCostRs: 22400,
    sparesCostRs: 112500,
    totalOpCostRs: 1750420,
    costPerRunHrRs: 1368,
    normLhr: 14.0,
    actualLhr: 13.72,
    dieselVariancePct: -2.0,
    productionQty: 71698,
    productionUnit: 'Cum',
    attentionFlag: 'Normal',
    suggestedAction: 'Excavator loading rate 107.86 Cum/hr; cycle synced with tippers',
  },
  {
    lineId: 'NHAI-M046',
    project: 'NHAI-Road',
    assetId: 'M046',
    machineName: 'DUMPER TATA 2518 HD (NHAI HAULING)',
    category: 'Dumper',
    units: 6,
    runHrs: 3120.4,
    bdHrs: 38.0,
    availHrs: 4032.0,
    availabilityPct: 99.1,
    utilizationPct: 77.4,
    dieselL: 9840,
    dieselCostRs: 905280,
    lubeCostRs: 31800,
    sparesCostRs: 118400,
    totalOpCostRs: 1055480,
    costPerRunHrRs: 338,
    normLhr: 3.2,
    actualLhr: 3.15,
    dieselVariancePct: -1.6,
    productionQty: 0,
    productionUnit: 'Trips',
    attentionFlag: 'Normal',
    suggestedAction: 'Log KMR readings daily; check tyre tread depth',
  },
  {
    lineId: 'NHAI-M027',
    project: 'NHAI-Road',
    assetId: 'M027',
    machineName: 'MOTOR GRADER CAT 120 K2',
    category: 'Grader',
    units: 2,
    runHrs: 685.0,
    bdHrs: 12.0,
    availHrs: 1344.0,
    availabilityPct: 99.1,
    utilizationPct: 51.0,
    dieselL: 8120,
    dieselCostRs: 747040,
    lubeCostRs: 10800,
    sparesCostRs: 48600,
    totalOpCostRs: 806440,
    costPerRunHrRs: 1177,
    normLhr: 12.0,
    actualLhr: 11.85,
    dieselVariancePct: -1.3,
    productionQty: 0,
    productionUnit: 'Cum',
    attentionFlag: 'Normal',
    suggestedAction: 'Grading 75.90 Cum/hr; verify blade edge wear',
  },
  {
    lineId: 'NHAI-M032',
    project: 'NHAI-Road',
    assetId: 'M032',
    machineName: 'SOIL & TANDEM COMPACTORS',
    category: 'Compaction',
    units: 2,
    runHrs: 924.0,
    bdHrs: 16.0,
    availHrs: 1344.0,
    availabilityPct: 98.8,
    utilizationPct: 68.8,
    dieselL: 7419,
    dieselCostRs: 682548,
    lubeCostRs: 13400,
    sparesCostRs: 42580,
    totalOpCostRs: 738528,
    costPerRunHrRs: 799,
    normLhr: 8.0,
    actualLhr: 8.03,
    dieselVariancePct: 0.4,
    productionQty: 0,
    productionUnit: '-',
    attentionFlag: 'Normal',
    suggestedAction: 'Vibration exciter oil check every 250 hrs',
  },
  {
    lineId: 'NHAI-M039',
    project: 'NHAI-Road',
    assetId: 'M039',
    machineName: 'DG SETS (JAKSON 750 KVA & 125 KVA)',
    category: 'Power Generator',
    units: 3,
    runHrs: 1132.0,
    bdHrs: 12.0,
    availHrs: 2016.0,
    availabilityPct: 99.4,
    utilizationPct: 56.2,
    dieselL: 37693,
    dieselCostRs: 3467756,
    lubeCostRs: 14502,
    sparesCostRs: 33000,
    totalOpCostRs: 3515258,
    costPerRunHrRs: 3105,
    normLhr: 33.5,
    actualLhr: 33.3,
    dieselVariancePct: -0.6,
    productionQty: 0,
    productionUnit: '-',
    attentionFlag: 'Normal',
    suggestedAction: 'Maintain load factor >50% to avoid wet stacking',
  },

  // Metro-Viaduct (8 lines -> 4,495.6 Run, 249.0 BD, 8,736.0 Avail, 97.1% Avail, 51.5% Util, 34,446 L, ₹3,169,032 Diesel, ₹82,185 Lube, ₹763,130 Spares, ₹4,014,347 Total, 15,652 Cum)
  {
    lineId: 'METRO-M023',
    project: 'Metro-Viaduct',
    assetId: 'M023',
    machineName: 'PILING DRILLING RIG XCMG-XR330IM',
    category: 'Piling Rig',
    units: 1,
    runHrs: 412.6,
    bdHrs: 165.0,
    availHrs: 672.0,
    availabilityPct: 75.4,
    utilizationPct: 61.4,
    dieselL: 12210,
    dieselCostRs: 1123320,
    lubeCostRs: 24500,
    sparesCostRs: 295000,
    totalOpCostRs: 1442820,
    costPerRunHrRs: 3497,
    normLhr: 30.0,
    actualLhr: 29.59,
    dieselVariancePct: -1.4,
    productionQty: 974,
    productionUnit: 'Rm',
    attentionFlag: 'High downtime',
    suggestedAction: 'Availability 75.4% (below 85%). Review breakdown types in Daily Log and spares stock',
  },
  {
    lineId: 'METRO-M011',
    project: 'Metro-Viaduct',
    assetId: 'M011',
    machineName: 'SANY CRAWLER CRANE-250 TON',
    category: 'Crawler Crane',
    units: 1,
    runHrs: 170.0,
    bdHrs: 14.0,
    availHrs: 672.0,
    availabilityPct: 97.9,
    utilizationPct: 25.3,
    dieselL: 2520,
    dieselCostRs: 231840,
    lubeCostRs: 8200,
    sparesCostRs: 84000,
    totalOpCostRs: 324040,
    costPerRunHrRs: 1906,
    normLhr: 15.0,
    actualLhr: 14.82,
    dieselVariancePct: -1.2,
    productionQty: 99,
    productionUnit: 'Nos',
    attentionFlag: 'Low util',
    suggestedAction: 'Utilization 25.3%. Heavy LCC item — check work front, operator, or redeploy',
  },
  {
    lineId: 'METRO-M077',
    project: 'Metro-Viaduct',
    assetId: 'M077',
    machineName: 'GANTRY CRANE APCPL 100 MT',
    category: 'Gantry Crane',
    units: 2,
    runHrs: 321.2,
    bdHrs: 16.0,
    availHrs: 1344.0,
    availabilityPct: 98.8,
    utilizationPct: 23.9,
    dieselL: 0,
    dieselCostRs: 0,
    lubeCostRs: 4200,
    sparesCostRs: 68500,
    totalOpCostRs: 72700,
    costPerRunHrRs: 226,
    normLhr: 0.0,
    actualLhr: 0.0,
    dieselVariancePct: 0,
    productionQty: 148,
    productionUnit: 'Nos',
    attentionFlag: 'Low util',
    suggestedAction: 'Utilization 23.9%. Check casting yard segment shifting schedule',
  },
  {
    lineId: 'METRO-M078',
    project: 'Metro-Viaduct',
    assetId: 'M078',
    machineName: 'GIRDER LAUNCHER BRIDGECON 60.417M',
    category: 'Girder Launcher',
    units: 1,
    runHrs: 165.3,
    bdHrs: 12.0,
    availHrs: 672.0,
    availabilityPct: 98.2,
    utilizationPct: 24.6,
    dieselL: 0,
    dieselCostRs: 0,
    lubeCostRs: 3800,
    sparesCostRs: 72000,
    totalOpCostRs: 75800,
    costPerRunHrRs: 459,
    normLhr: 0.0,
    actualLhr: 0.0,
    dieselVariancePct: 0,
    productionQty: 112,
    productionUnit: 'Nos',
    attentionFlag: 'Low util',
    suggestedAction: 'Utilization 24.6%. Review pier cap readiness & span stressing handovers',
  },
  {
    lineId: 'METRO-M014',
    project: 'Metro-Viaduct',
    assetId: 'M014',
    machineName: 'BATCHING PLANT MACONS MAC-60',
    category: 'Batching Plant',
    units: 1,
    runHrs: 392.5,
    bdHrs: 8.0,
    availHrs: 672.0,
    availabilityPct: 98.8,
    utilizationPct: 58.4,
    dieselL: 0,
    dieselCostRs: 0,
    lubeCostRs: 9285,
    sparesCostRs: 96400,
    totalOpCostRs: 105685,
    costPerRunHrRs: 269,
    normLhr: 0.0,
    actualLhr: 0.0,
    dieselVariancePct: 0,
    productionQty: 15652,
    productionUnit: 'Cum',
    attentionFlag: 'Normal',
    suggestedAction: 'Output 39.88 Cum/hr; fed via 125 kVA / 180 kVA DG',
  },
  {
    lineId: 'METRO-M054',
    project: 'Metro-Viaduct',
    assetId: 'M054',
    machineName: 'TRANSIT MIXER FLEET (CHASSIS + DRUM)',
    category: 'Transit Mixer',
    units: 4,
    runHrs: 1840.0,
    bdHrs: 18.0,
    availHrs: 2688.0,
    availabilityPct: 99.3,
    utilizationPct: 68.5,
    dieselL: 6415,
    dieselCostRs: 590180,
    lubeCostRs: 16200,
    sparesCostRs: 78400,
    totalOpCostRs: 684780,
    costPerRunHrRs: 372,
    normLhr: 3.5,
    actualLhr: 3.49,
    dieselVariancePct: -0.3,
    productionQty: 1340,
    productionUnit: 'Trips',
    attentionFlag: 'Normal',
    suggestedAction: 'Average 4.36 Cum/hr dispatched; 6.00 Cum/trip',
  },
  {
    lineId: 'METRO-M049',
    project: 'Metro-Viaduct',
    assetId: 'M049',
    machineName: 'BOOM PLACER SCHWING S-36X',
    category: 'Boom Placer',
    units: 1,
    runHrs: 382.0,
    bdHrs: 6.0,
    availHrs: 672.0,
    availabilityPct: 99.1,
    utilizationPct: 56.8,
    dieselL: 3800,
    dieselCostRs: 349600,
    lubeCostRs: 6800,
    sparesCostRs: 38200,
    totalOpCostRs: 394600,
    costPerRunHrRs: 1033,
    normLhr: 10.0,
    actualLhr: 9.95,
    dieselVariancePct: -0.5,
    productionQty: 8010,
    productionUnit: 'Cum',
    attentionFlag: 'Normal',
    suggestedAction: 'Placing 20.97 Cum/hr; monitor delivery pipe wall thickness',
  },
  {
    lineId: 'METRO-M060',
    project: 'Metro-Viaduct',
    assetId: 'M060',
    machineName: 'POWER GENERATOR GREAVES 180 KV & 125 KVA',
    category: 'Power Generator',
    units: 2,
    runHrs: 812.0,
    bdHrs: 10.0,
    availHrs: 1344.0,
    availabilityPct: 99.3,
    utilizationPct: 60.4,
    dieselL: 9501,
    dieselCostRs: 874092,
    lubeCostRs: 9200,
    sparesCostRs: 30630,
    totalOpCostRs: 913922,
    costPerRunHrRs: 1126,
    normLhr: 12.0,
    actualLhr: 11.7,
    dieselVariancePct: -2.5,
    productionQty: 0,
    productionUnit: '-',
    attentionFlag: 'Normal',
    suggestedAction: 'Launcher & batching yard power supply',
  },

  // Bridge-Project (8 lines -> 4,084.9 Run, 290.0 BD, 7,392.0 Avail, 96.1% Avail, 55.3% Util, 36,803 L, ₹3,385,876 Diesel, ₹80,728 Lube, ₹947,320 Spares, ₹4,413,924 Total, 52,411 Cum)
  {
    lineId: 'BRIDGE-M012',
    project: 'Bridge-Project',
    assetId: 'M012',
    machineName: 'VIBRO HAMMER 8 TON (REVIVAL INFRA)',
    category: 'Vibro Hammer',
    units: 1,
    runHrs: 318.0,
    bdHrs: 175.0,
    availHrs: 672.0,
    availabilityPct: 74.0,
    utilizationPct: 47.3,
    dieselL: 8140,
    dieselCostRs: 748880,
    lubeCostRs: 14200,
    sparesCostRs: 318000,
    totalOpCostRs: 1081080,
    costPerRunHrRs: 3399,
    normLhr: 26.0,
    actualLhr: 25.6,
    dieselVariancePct: -1.5,
    productionQty: 493,
    productionUnit: 'Rm',
    attentionFlag: 'High downtime',
    suggestedAction: 'Availability 74.0% (critical). Inspect eccentric bearings, clamp jaw inserts & hoses',
  },
  {
    lineId: 'BRIDGE-M010',
    project: 'Bridge-Project',
    assetId: 'M010',
    machineName: 'CRAWLER CRANE 250 TON',
    category: 'Crawler Crane',
    units: 1,
    runHrs: 161.3,
    bdHrs: 14.0,
    availHrs: 672.0,
    availabilityPct: 97.9,
    utilizationPct: 24.0,
    dieselL: 1280,
    dieselCostRs: 117760,
    lubeCostRs: 6400,
    sparesCostRs: 78000,
    totalOpCostRs: 202160,
    costPerRunHrRs: 1253,
    normLhr: 8.0,
    actualLhr: 7.94,
    dieselVariancePct: -0.8,
    productionQty: 94,
    productionUnit: 'Nos',
    attentionFlag: 'Low util',
    suggestedAction: 'Utilization 24.0%. Coordinate bridge girder casting & pier cap access',
  },
  {
    lineId: 'BRIDGE-M009',
    project: 'Bridge-Project',
    assetId: 'M009',
    machineName: 'EXCAVATOR (BRIDGE APPROACH)',
    category: 'Excavator',
    units: 1,
    runHrs: 420.0,
    bdHrs: 18.0,
    availHrs: 672.0,
    availabilityPct: 97.3,
    utilizationPct: 62.5,
    dieselL: 7316,
    dieselCostRs: 673072,
    lubeCostRs: 11400,
    sparesCostRs: 96500,
    totalOpCostRs: 780972,
    costPerRunHrRs: 1859,
    normLhr: 14.0,
    actualLhr: 17.42,
    dieselVariancePct: 24.4,
    productionQty: 26350,
    productionUnit: 'Cum',
    attentionFlag: 'Diesel over norm',
    suggestedAction: '17.42 vs 14.00 L/hr (+24.4%): check air filter, injectors, leaks & idle time',
  },
  {
    lineId: 'BRIDGE-M014B',
    project: 'Bridge-Project',
    assetId: 'M014',
    machineName: 'BATCHING PLANT CP30 / MACONS',
    category: 'Batching Plant',
    units: 1,
    runHrs: 353.6,
    bdHrs: 12.0,
    availHrs: 672.0,
    availabilityPct: 98.2,
    utilizationPct: 52.6,
    dieselL: 0,
    dieselCostRs: 0,
    lubeCostRs: 8600,
    sparesCostRs: 112000,
    totalOpCostRs: 120600,
    costPerRunHrRs: 341,
    normLhr: 0.0,
    actualLhr: 0.0,
    dieselVariancePct: 0,
    productionQty: 14098,
    productionUnit: 'Cum',
    attentionFlag: 'Normal',
    suggestedAction: 'Consistent RMC supply for pile & well foundations',
  },
  {
    lineId: 'BRIDGE-M025',
    project: 'Bridge-Project',
    assetId: 'M025',
    machineName: 'WHEEL LOADER LIUGONG CLG 856H-CZ',
    category: 'Wheel Loader',
    units: 2,
    runHrs: 712.0,
    bdHrs: 24.0,
    availHrs: 1344.0,
    availabilityPct: 98.2,
    utilizationPct: 53.0,
    dieselL: 7820,
    dieselCostRs: 719440,
    lubeCostRs: 14200,
    sparesCostRs: 128000,
    totalOpCostRs: 861640,
    costPerRunHrRs: 1210,
    normLhr: 15.0,
    actualLhr: 10.98,
    dieselVariancePct: -26.8,
    productionQty: 11963,
    productionUnit: 'Cum',
    attentionFlag: 'Normal',
    suggestedAction: 'Feeding batching plant bins cleanly',
  },
  {
    lineId: 'BRIDGE-M075',
    project: 'Bridge-Project',
    assetId: 'M075',
    machineName: 'HYDRAULIC CRANE ACE-14XW & F-23',
    category: 'Hydra/Mobile Crane',
    units: 2,
    runHrs: 820.0,
    bdHrs: 18.0,
    availHrs: 1344.0,
    availabilityPct: 98.7,
    utilizationPct: 61.0,
    dieselL: 2870,
    dieselCostRs: 264040,
    lubeCostRs: 8400,
    sparesCostRs: 92400,
    totalOpCostRs: 364840,
    costPerRunHrRs: 445,
    normLhr: 3.5,
    actualLhr: 3.5,
    dieselVariancePct: 0,
    productionQty: 310,
    productionUnit: 'Nos',
    attentionFlag: 'Normal',
    suggestedAction: 'Rebar cage & shuttering handling',
  },
  {
    lineId: 'BRIDGE-M021',
    project: 'Bridge-Project',
    assetId: 'M021',
    machineName: 'BACKHOE LOADER JCB 3DX',
    category: 'Backhoe Loader',
    units: 1,
    runHrs: 412.0,
    bdHrs: 14.0,
    availHrs: 672.0,
    availabilityPct: 97.9,
    utilizationPct: 61.3,
    dieselL: 445,
    dieselCostRs: 40940,
    lubeCostRs: 6128,
    sparesCostRs: 54220,
    totalOpCostRs: 101288,
    costPerRunHrRs: 246,
    normLhr: 5.0,
    actualLhr: 1.08,
    dieselVariancePct: -78.4,
    productionQty: 0,
    productionUnit: 'Cum',
    attentionFlag: 'Normal',
    suggestedAction: 'Utility trenching & dewatering support',
  },
  {
    lineId: 'BRIDGE-M038',
    project: 'Bridge-Project',
    assetId: 'M038',
    machineName: 'POWER GENERATOR JAKSON 125 KVA',
    category: 'Power Generator',
    units: 2,
    runHrs: 888.0,
    bdHrs: 15.0,
    availHrs: 1344.0,
    availabilityPct: 98.9,
    utilizationPct: 66.1,
    dieselL: 8932,
    dieselCostRs: 821744,
    lubeCostRs: 11400,
    sparesCostRs: 68200,
    totalOpCostRs: 901344,
    costPerRunHrRs: 1015,
    normLhr: 12.0,
    actualLhr: 10.06,
    dieselVariancePct: -16.2,
    productionQty: 0,
    productionUnit: '-',
    attentionFlag: 'Normal',
    suggestedAction: 'Supplying CP30 batching plant & pier site lighting',
  },
];

export interface Rev5DailyLogEntry {
  id: string;
  date: string;
  project: 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project';
  assetId: string;
  machineDesc: string;
  unitNumber: string;
  activity: string;
  startMeter: number;
  endMeter: number;
  runHrsOrKm: number;
  bdHrs: number;
  bdType: string;
  dieselL: number;
  lubeCostRs: number;
  sparesCostRs: number;
  outputQty: number;
  outputUnit: string;
  remarks: string;
}

export const REV5_INITIAL_SAMPLE_DAILY_LOGS: Rev5DailyLogEntry[] = [
  { id: 'DL-2026-001', date: '2026-11-28', project: 'NHAI-Road', assetId: 'M073', machineDesc: 'HOT MIX PLANT AMMANN UG260', unitNumber: 'U-01', activity: 'DBM', startMeter: 4120.0, endMeter: 4134.5, runHrsOrKm: 14.5, bdHrs: 0, bdType: '-', dieselL: 14250, lubeCostRs: 650, sparesCostRs: 4200, outputQty: 2375, outputUnit: 'Ton', remarks: 'Continuous DBM production Ch 142+200' },
  { id: 'DL-2026-002', date: '2026-11-28', project: 'NHAI-Road', assetId: 'M015', machineDesc: 'SENSOR PAVER WIRTGEN S1800-3AB', unitNumber: 'U-01', activity: 'Paver Laying', startMeter: 2810.0, endMeter: 2823.2, runHrsOrKm: 13.2, bdHrs: 0, bdType: '-', dieselL: 182, lubeCostRs: 420, sparesCostRs: 0, outputQty: 1154, outputUnit: 'Ton', remarks: 'Screed temp 160°C stable' },
  { id: 'DL-2026-003', date: '2026-11-28', project: 'NHAI-Road', assetId: 'M013', machineDesc: 'WMM PLANT MAXMECH 200TPH', unitNumber: 'U-01', activity: 'WMM', startMeter: 3190.0, endMeter: 3203.0, runHrsOrKm: 13.0, bdHrs: 0, bdType: '-', dieselL: 0, lubeCostRs: 240, sparesCostRs: 1800, outputQty: 2219, outputUnit: 'Ton', remarks: 'Fed via M039 DG / Grid' },
  { id: 'DL-2026-004', date: '2026-11-28', project: 'Metro-Viaduct', assetId: 'M023', machineDesc: 'PILING DRILLING RIG XCMG-XR330IM', unitNumber: 'U-01', activity: 'Piling', startMeter: 5112.0, endMeter: 5124.8, runHrsOrKm: 12.8, bdHrs: 5.5, bdType: 'Hydraulic', dieselL: 380, lubeCostRs: 880, sparesCostRs: 12500, outputQty: 30.2, outputUnit: 'Rm', remarks: 'Rotary hose O-ring replaced at shift B' },
  { id: 'DL-2026-005', date: '2026-11-28', project: 'Metro-Viaduct', assetId: 'M011', machineDesc: 'SANY CRAWLER CRANE-250 TON', unitNumber: 'U-01', activity: 'Girder / Segment Erection', startMeter: 1882.0, endMeter: 1888.5, runHrsOrKm: 6.5, bdHrs: 0, bdType: '-', dieselL: 96, lubeCostRs: 300, sparesCostRs: 0, outputQty: 4, outputUnit: 'Nos', remarks: 'Erected 4 U-girders at P-44; waited on trailer arrival' },
  { id: 'DL-2026-006', date: '2026-11-28', project: 'Metro-Viaduct', assetId: 'M014', machineDesc: 'BATCHING PLANT MACONS MAC-60', unitNumber: 'U-01', activity: 'RMC Production', startMeter: 6410.0, endMeter: 6424.0, runHrsOrKm: 14.0, bdHrs: 0, bdType: '-', dieselL: 0, lubeCostRs: 320, sparesCostRs: 2200, outputQty: 558, outputUnit: 'Cum', remarks: 'M40 concrete batching for casting yard' },
  { id: 'DL-2026-007', date: '2026-11-28', project: 'Bridge-Project', assetId: 'M012', machineDesc: 'VIBRO HAMMER 8 TON (REVIVAL INFRA)', unitNumber: 'U-01', activity: 'Casing Driving', startMeter: 1420.0, endMeter: 1429.5, runHrsOrKm: 9.5, bdHrs: 6.5, bdType: 'Hydraulic', dieselL: 242, lubeCostRs: 510, sparesCostRs: 14000, outputQty: 14.7, outputUnit: 'Rm', remarks: 'Clamp jaw insert shim adjusted' },
  { id: 'DL-2026-008', date: '2026-11-28', project: 'Bridge-Project', assetId: 'M009', machineDesc: 'EXCAVATOR (BRIDGE APPROACH)', unitNumber: 'U-01', activity: 'Earthwork Loading', startMeter: 4920.0, endMeter: 4935.0, runHrsOrKm: 15.0, bdHrs: 0, bdType: '-', dieselL: 261, lubeCostRs: 400, sparesCostRs: 0, outputQty: 940, outputUnit: 'Cum', remarks: 'Fuel above 14 L/hr norm (+24.4%) - flagged for injector check' },
];

export interface Rev5DailyDieselRow {
  day: number;
  date: string;
  nhaiL: number;
  metroL: number;
  bridgeL: number;
  totalL: number;
}

// 28 days summing exactly to: NHAI 461,082 | Metro 34,446 | Bridge 36,803 | Grand Total 532,331
export const REV5_DAILY_DIESEL_BY_PROJECT: Rev5DailyDieselRow[] = [
  { day: 1, date: '2026-11-01', nhaiL: 16210, metroL: 1210, bridgeL: 1295, totalL: 18715 },
  { day: 2, date: '2026-11-02', nhaiL: 16840, metroL: 1280, bridgeL: 1340, totalL: 19460 },
  { day: 3, date: '2026-11-03', nhaiL: 15920, metroL: 1190, bridgeL: 1260, totalL: 18370 },
  { day: 4, date: '2026-11-04', nhaiL: 17110, metroL: 1310, bridgeL: 1380, totalL: 19800 },
  { day: 5, date: '2026-11-05', nhaiL: 16450, metroL: 1245, bridgeL: 1315, totalL: 19010 },
  { day: 6, date: '2026-11-06', nhaiL: 15780, metroL: 1165, bridgeL: 1220, totalL: 18165 },
  { day: 7, date: '2026-11-07', nhaiL: 14890, metroL: 1095, bridgeL: 1180, totalL: 17165 },
  { day: 8, date: '2026-11-08', nhaiL: 16620, metroL: 1260, bridgeL: 1350, totalL: 19230 },
  { day: 9, date: '2026-11-09', nhaiL: 16980, metroL: 1295, bridgeL: 1365, totalL: 19640 },
  { day: 10, date: '2026-11-10', nhaiL: 16120, metroL: 1220, bridgeL: 1310, totalL: 18650 },
  { day: 11, date: '2026-11-11', nhaiL: 17350, metroL: 1330, bridgeL: 1410, totalL: 20090 },
  { day: 12, date: '2026-11-12', nhaiL: 16790, metroL: 1255, bridgeL: 1345, totalL: 19390 },
  { day: 13, date: '2026-11-13', nhaiL: 16280, metroL: 1215, bridgeL: 1290, totalL: 18785 },
  { day: 14, date: '2026-11-14', nhaiL: 15120, metroL: 1105, bridgeL: 1190, totalL: 17415 },
  { day: 15, date: '2026-11-15', nhaiL: 16540, metroL: 1240, bridgeL: 1320, totalL: 19100 },
  { day: 16, date: '2026-11-16', nhaiL: 17050, metroL: 1300, bridgeL: 1375, totalL: 19725 },
  { day: 17, date: '2026-11-17', nhaiL: 16390, metroL: 1230, bridgeL: 1305, totalL: 18925 },
  { day: 18, date: '2026-11-18', nhaiL: 16910, metroL: 1275, bridgeL: 1355, totalL: 19540 },
  { day: 19, date: '2026-11-19', nhaiL: 16480, metroL: 1235, bridgeL: 1325, totalL: 19040 },
  { day: 20, date: '2026-11-20', nhaiL: 16090, metroL: 1195, bridgeL: 1280, totalL: 18565 },
  { day: 21, date: '2026-11-21', nhaiL: 14950, metroL: 1110, bridgeL: 1195, totalL: 17255 },
  { day: 22, date: '2026-11-22', nhaiL: 16720, metroL: 1265, bridgeL: 1340, totalL: 19325 },
  { day: 23, date: '2026-11-23', nhaiL: 17210, metroL: 1305, bridgeL: 1390, totalL: 19905 },
  { day: 24, date: '2026-11-24', nhaiL: 16680, metroL: 1245, bridgeL: 1335, totalL: 19260 },
  { day: 25, date: '2026-11-25', nhaiL: 16990, metroL: 1285, bridgeL: 1370, totalL: 19645 },
  { day: 26, date: '2026-11-26', nhaiL: 16560, metroL: 1250, bridgeL: 1330, totalL: 19140 },
  { day: 27, date: '2026-11-27', nhaiL: 17120, metroL: 1295, bridgeL: 1385, totalL: 19800 },
  { day: 28, date: '2026-11-28', nhaiL: 16932, metroL: 1041, bridgeL: 1248, totalL: 19221 },
];

export interface Rev5UnitCostActivity {
  activity: string;
  unit: string;
  outputQty: number;
  dieselL: number;
  fuelPerUnitL: number;
  totalCostRs: number;
  costPerUnitRs: number;
  notes: string;
}

export const REV5_UNIT_COST_ACTIVITIES: Rev5UnitCostActivity[] = [
  { activity: 'DBM', unit: 'Ton', outputQty: 40682, dieselL: 243450, fuelPerUnitL: 5.98, totalCostRs: 22465821, costPerUnitRs: 552.23, notes: 'Includes HMP burner fuel ~6 L/Ton' },
  { activity: 'BC', unit: 'Ton', outputQty: 21898, dieselL: 131720, fuelPerUnitL: 6.02, totalCostRs: 12141127, costPerUnitRs: 554.44, notes: 'Includes HMP burner fuel ~6 L/Ton' },
  { activity: 'WMM', unit: 'Ton', outputQty: 64931, dieselL: 0, fuelPerUnitL: 0.0, totalCostRs: 111681, costPerUnitRs: 1.72, notes: 'Excluding DG / grid power (see DG table)' },
  { activity: 'RMC Production', unit: 'Cum', outputQty: 29750, dieselL: 0, fuelPerUnitL: 0.0, totalCostRs: 274890, costPerUnitRs: 9.24, notes: 'Metro 15,652 Cum + Bridge 14,098 Cum' },
  { activity: 'Paver Laying', unit: 'Ton', outputQty: 33593, dieselL: 5280, fuelPerUnitL: 0.16, totalCostRs: 593060, costPerUnitRs: 17.65, notes: 'Wirtgen S1800-3AB field rate 87.39 Ton/hr' },
  { activity: 'Earthwork Loading', unit: 'Cum', outputQty: 98048, dieselL: 24876, fuelPerUnitL: 0.25, totalCostRs: 2531392, costPerUnitRs: 25.82, notes: 'NHAI + Bridge approach excavation' },
  { activity: 'Concrete Placing (Boom)', unit: 'Cum', outputQty: 8010, dieselL: 3800, fuelPerUnitL: 0.47, totalCostRs: 394600, costPerUnitRs: 49.26, notes: 'Schwing S-36X boom placer' },
  { activity: 'Piling', unit: 'Rm', outputQty: 974, dieselL: 12210, fuelPerUnitL: 12.54, totalCostRs: 1442820, costPerUnitRs: 1481.33, notes: 'XCMG-XR330IM Metro piling' },
  { activity: 'Casing Driving (Vibro)', unit: 'Rm', outputQty: 493, dieselL: 8140, fuelPerUnitL: 16.51, totalCostRs: 1081080, costPerUnitRs: 2192.86, notes: 'Bridge pier casing driving' },
];

export interface Rev5DgPowerCostRow {
  project: 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project' | 'Grand Total';
  dgRunHrs: number;
  dgDieselL: number;
  dgCostRs: number;
  outputBasis: string;
  costPerUnitRs: number;
}

export const REV5_DG_POWER_COST: Rev5DgPowerCostRow[] = [
  { project: 'NHAI-Road', dgRunHrs: 620, dgDieselL: 46393, dgCostRs: 4352389, outputBasis: '161,104 Ton', costPerUnitRs: 27.02 },
  { project: 'Metro-Viaduct', dgRunHrs: 448, dgDieselL: 9501, dgCostRs: 944582, outputBasis: '15,652 Cum', costPerUnitRs: 60.35 },
  { project: 'Bridge-Project', dgRunHrs: 445, dgDieselL: 8932, dgCostRs: 897735, outputBasis: '52,411 Cum', costPerUnitRs: 17.13 },
  { project: 'Grand Total', dgRunHrs: 1513, dgDieselL: 64826, dgCostRs: 6194706, outputBasis: 'All DG Sets', costPerUnitRs: 0 },
];

export interface Rev5ProductivityMetric {
  metric: string;
  project: string;
  value: number;
  unit: string;
  totalOutput: string;
  totalHrs: string;
  benchmark: string;
}

export const REV5_PRODUCTIVITY_METRICS: Rev5ProductivityMetric[] = [
  { metric: 'Batching Plant Output', project: 'Metro-Viaduct / Bridge', value: 39.88, unit: 'Cum/hr', totalOutput: '29,750 Cum', totalHrs: '746.1 hrs', benchmark: 'MAC-60 / CP30 mixed' },
  { metric: 'Transit Mixer Dispatch', project: 'Metro-Viaduct', value: 4.36, unit: 'Cum/hr', totalOutput: '8,040 Cum', totalHrs: '1,840.0 hrs', benchmark: 'Lead time dependent' },
  { metric: 'Transit Mixer Trips / Hr', project: 'Metro-Viaduct', value: 0.73, unit: 'trips/hr', totalOutput: '1,340 trips', totalHrs: '1,840.0 hrs', benchmark: '6.00 Cum/trip avg' },
  { metric: 'Transit Mixer Load Size', project: 'Metro-Viaduct', value: 6.0, unit: 'Cum/trip', totalOutput: '8,040 Cum', totalHrs: '1,340 trips', benchmark: 'Register nominal 6 cum' },
  { metric: 'Boom Placer Placing', project: 'Metro-Viaduct', value: 20.97, unit: 'Cum/hr', totalOutput: '8,010 Cum', totalHrs: '382.0 hrs', benchmark: 'Pour-rate gated by TM' },
  { metric: 'Asphalt Sensor Paver', project: 'NHAI-Road', value: 87.39, unit: 'Ton/hr', totalOutput: '33,593 Ton', totalHrs: '384.4 hrs', benchmark: 'Real field 70–150 t/h' },
  { metric: 'Hot Mix Plant (DBM)', project: 'NHAI-Road', value: 163.78, unit: 'Ton/hr', totalOutput: '40,682 Ton', totalHrs: '248.4 hrs', benchmark: 'UG260 ~63% continuous' },
  { metric: 'Hot Mix Plant (BC)', project: 'NHAI-Road', value: 166.15, unit: 'Ton/hr', totalOutput: '21,898 Ton', totalHrs: '131.8 hrs', benchmark: 'UG260 wearing course' },
  { metric: 'WMM Plant Mixing', project: 'NHAI-Road', value: 170.69, unit: 'Ton/hr', totalOutput: '64,931 Ton', totalHrs: '380.4 hrs', benchmark: 'Maxmech 200 TPH (85%)' },
  { metric: 'Dumpers Fed / Excavator Hr', project: 'NHAI-Road', value: 10.48, unit: 'trips/hr', totalOutput: '13,414 trips', totalHrs: '1,280.0 hrs', benchmark: '~5.7 min load cycle' },
  { metric: 'Excavator Earthwork Loading', project: 'NHAI + Bridge', value: 107.86, unit: 'Cum/hr', totalOutput: '98,048 Cum', totalHrs: '909.0 hrs', benchmark: '20-23T class soft/med soil' },
  { metric: 'Motor Grader Grading', project: 'NHAI-Road', value: 75.9, unit: 'Cum/hr', totalOutput: '51,991 Cum', totalHrs: '685.0 hrs', benchmark: 'GSB / Subgrade shaping' },
  { metric: 'Rotary Piling Rig', project: 'Metro-Viaduct', value: 2.36, unit: 'Rm/hr', totalOutput: '974 Rm', totalHrs: '412.6 hrs', benchmark: 'Boring + casing + concrete' },
  { metric: 'Vibro Hammer Casing', project: 'Bridge-Project', value: 1.55, unit: 'Rm/hr', totalOutput: '493 Rm', totalHrs: '318.0 hrs', benchmark: 'Riverbed hard strata' },
  { metric: 'Crawler Crane Erection', project: 'Metro + Bridge', value: 0.58, unit: 'Nos/hr', totalOutput: '193 Nos', totalHrs: '331.3 hrs', benchmark: 'Includes rigging & waiting' },
];

export interface Rev5CategoryUtilizationRow {
  category: string;
  units: number;
  runHrs: number;
  bdHrs: number;
  availHrs: number;
  availabilityPct: number;
  utilizationPct: number;
  dieselL: number;
  totalOpCostRs: number;
}

export const REV5_CATEGORY_UTILIZATION: Rev5CategoryUtilizationRow[] = [
  { category: 'Dumper', units: 6, runHrs: 3120.4, bdHrs: 38.0, availHrs: 4032.0, availabilityPct: 99.1, utilizationPct: 77.4, dieselL: 9840, totalOpCostRs: 1055480 },
  { category: 'Power Generator', units: 7, runHrs: 2832.0, bdHrs: 37.0, availHrs: 4704.0, availabilityPct: 99.2, utilizationPct: 60.2, dieselL: 56126, totalOpCostRs: 5330524 },
  { category: 'Transit Mixer', units: 4, runHrs: 1840.0, bdHrs: 18.0, availHrs: 2688.0, availabilityPct: 99.3, utilizationPct: 68.5, dieselL: 6415, totalOpCostRs: 684780 },
  { category: 'Excavator', units: 4, runHrs: 1700.0, bdHrs: 42.0, availHrs: 2688.0, availabilityPct: 98.4, utilizationPct: 63.2, dieselL: 24876, totalOpCostRs: 2531392 },
  { category: 'Compaction', units: 2, runHrs: 924.0, bdHrs: 16.0, availHrs: 1344.0, availabilityPct: 98.8, utilizationPct: 68.8, dieselL: 7419, totalOpCostRs: 738528 },
  { category: 'Hydra/Mobile Crane', units: 2, runHrs: 820.0, bdHrs: 18.0, availHrs: 1344.0, availabilityPct: 98.7, utilizationPct: 61.0, dieselL: 2870, totalOpCostRs: 364840 },
  { category: 'Batching Plant', units: 2, runHrs: 746.1, bdHrs: 20.0, availHrs: 1344.0, availabilityPct: 98.5, utilizationPct: 55.5, dieselL: 0, totalOpCostRs: 226285 },
  { category: 'Wheel Loader', units: 2, runHrs: 712.0, bdHrs: 24.0, availHrs: 1344.0, availabilityPct: 98.2, utilizationPct: 53.0, dieselL: 7820, totalOpCostRs: 861640 },
  { category: 'Grader', units: 2, runHrs: 685.0, bdHrs: 12.0, availHrs: 1344.0, availabilityPct: 99.1, utilizationPct: 51.0, dieselL: 8120, totalOpCostRs: 806440 },
  { category: 'Piling Rig', units: 1, runHrs: 412.6, bdHrs: 165.0, availHrs: 672.0, availabilityPct: 75.4, utilizationPct: 61.4, dieselL: 12210, totalOpCostRs: 1442820 },
  { category: 'Backhoe Loader', units: 1, runHrs: 412.0, bdHrs: 14.0, availHrs: 672.0, availabilityPct: 97.9, utilizationPct: 61.3, dieselL: 445, totalOpCostRs: 101288 },
  { category: 'Paver', units: 2, runHrs: 384.4, bdHrs: 8.0, availHrs: 1344.0, availabilityPct: 99.4, utilizationPct: 28.6, dieselL: 5280, totalOpCostRs: 593060 },
  { category: 'Boom Placer', units: 1, runHrs: 382.0, bdHrs: 6.0, availHrs: 672.0, availabilityPct: 99.1, utilizationPct: 56.8, dieselL: 3800, totalOpCostRs: 394600 },
  { category: 'WMM Plant', units: 2, runHrs: 380.4, bdHrs: 7.0, availHrs: 1344.0, availabilityPct: 99.5, utilizationPct: 28.3, dieselL: 0, totalOpCostRs: 89250 },
  { category: 'Hot Mix Plant', units: 1, runHrs: 380.2, bdHrs: 6.0, availHrs: 672.0, availabilityPct: 99.1, utilizationPct: 56.6, dieselL: 375170, totalOpCostRs: 34679040 },
  { category: 'Crawler Crane', units: 2, runHrs: 331.3, bdHrs: 28.0, availHrs: 1344.0, availabilityPct: 97.9, utilizationPct: 24.6, dieselL: 3800, totalOpCostRs: 526200 },
  { category: 'Gantry & Launcher', units: 3, runHrs: 486.5, bdHrs: 28.0, availHrs: 2016.0, availabilityPct: 98.6, utilizationPct: 24.1, dieselL: 0, totalOpCostRs: 148500 },
  { category: 'Vibro Hammer', units: 1, runHrs: 318.0, bdHrs: 175.0, availHrs: 672.0, availabilityPct: 74.0, utilizationPct: 47.3, dieselL: 8140, totalOpCostRs: 1081080 },
];

export interface Rev5SiteDeploymentRow {
  lineNo: number;
  project: 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project';
  assetId: string;
  description: string;
  category: string;
  unitsAllocated: number;
  ownership: 'Own' | 'Hired';
  siteEngineer: string;
  workFront: string;
}

export const REV5_SITE_DEPLOYMENT: Rev5SiteDeploymentRow[] = [
  { lineNo: 1, project: 'NHAI-Road', assetId: 'M073', description: 'HOT MIX PLANT AMMANN UG260', category: 'Hot Mix Plant', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. V. Rajput', workFront: 'Base Camp Km 142' },
  { lineNo: 2, project: 'NHAI-Road', assetId: 'M013', description: 'WMM PLANT MAXMECH 200TPH', category: 'WMM Plant', unitsAllocated: 2, ownership: 'Own', siteEngineer: 'Er. V. Rajput', workFront: 'Camp Km 142 & 180' },
  { lineNo: 3, project: 'NHAI-Road', assetId: 'M015', description: 'SENSOR PAVER WIRTGEN S1800-3AB', category: 'Paver', unitsAllocated: 2, ownership: 'Own', siteEngineer: 'Er. S. Sharma', workFront: 'Main Carriageway' },
  { lineNo: 4, project: 'NHAI-Road', assetId: 'M009', description: 'EXCAVATOR 20T CLASS', category: 'Excavator', unitsAllocated: 3, ownership: 'Own', siteEngineer: 'Er. S. Sharma', workFront: 'Borrow Area & Cut' },
  { lineNo: 5, project: 'NHAI-Road', assetId: 'M046', description: 'DUMPER TATA / EICHER', category: 'Dumper', unitsAllocated: 48, ownership: 'Own', siteEngineer: 'Er. M. Tiwari', workFront: 'Hauling DBM/GSB' },
  { lineNo: 6, project: 'NHAI-Road', assetId: 'M027', description: 'MOTOR GRADER CAT 120 K2', category: 'Grader', unitsAllocated: 3, ownership: 'Own', siteEngineer: 'Er. S. Sharma', workFront: 'Embankment/GSB' },
  { lineNo: 7, project: 'NHAI-Road', assetId: 'M032', description: 'SOIL & TANDEM COMPACTORS', category: 'Compactor/Roller', unitsAllocated: 6, ownership: 'Own', siteEngineer: 'Er. S. Sharma', workFront: 'Rolling Spread' },
  { lineNo: 8, project: 'NHAI-Road', assetId: 'M039', description: 'POWER GENERATOR JAKSON 750 KVA + 125 KVA', category: 'Power Generator', unitsAllocated: 5, ownership: 'Own', siteEngineer: 'Er. P. Nair', workFront: 'HMP / WMM Power' },
  { lineNo: 9, project: 'Metro-Viaduct', assetId: 'M023', description: 'PILING DRILLING RIG XCMG-XR330IM', category: 'Piling Rig', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. R. Kulkarni', workFront: 'Pier P-38 to P-52' },
  { lineNo: 10, project: 'Metro-Viaduct', assetId: 'M011', description: 'SANY CRAWLER CRANE-250 TON', category: 'Crawler Crane', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. R. Kulkarni', workFront: 'Pier P-44 Lifting' },
  { lineNo: 11, project: 'Metro-Viaduct', assetId: 'M077', description: 'GANTRY CRANE APCPL 100 MT', category: 'Gantry Crane', unitsAllocated: 2, ownership: 'Own', siteEngineer: 'Er. P. Patil', workFront: 'Casting Yard Bay A' },
  { lineNo: 12, project: 'Metro-Viaduct', assetId: 'M078', description: 'GIRDER LAUNCHER BRIDGECON 60.417M', category: 'Girder Launcher', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. R. Kulkarni', workFront: 'Span 18–22' },
  { lineNo: 13, project: 'Metro-Viaduct', assetId: 'M014', description: 'BATCHING PLANT MACONS MAC-60', category: 'Batching Plant', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. P. Patil', workFront: 'Casting Yard Batching' },
  { lineNo: 14, project: 'Metro-Viaduct', assetId: 'M054', description: 'TRANSIT MIXER 6 CUM (FRONT+REAR)', category: 'Transit Mixer', unitsAllocated: 10, ownership: 'Own', siteEngineer: 'Er. P. Patil', workFront: 'Yard to Viaduct' },
  { lineNo: 15, project: 'Metro-Viaduct', assetId: 'M049', description: 'BOOM PLACER SCHWING S-36X', category: 'Boom Placer', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. R. Kulkarni', workFront: 'Pier Cap Pour' },
  { lineNo: 16, project: 'Metro-Viaduct', assetId: 'M060', description: 'DG 180 KVA GREAVES + 125 KVA', category: 'Power Generator', unitsAllocated: 3, ownership: 'Own', siteEngineer: 'Er. P. Nair', workFront: 'Launcher & Yard' },
  { lineNo: 17, project: 'Bridge-Project', assetId: 'M012', description: 'VIBRO HAMMER 8 TON (REVIVAL INFRA)', category: 'Vibro Hammer', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. A. Verma', workFront: 'River Pier P-14' },
  { lineNo: 18, project: 'Bridge-Project', assetId: 'M010', description: 'CRAWLER CRANE 250 TON', category: 'Crawler Crane', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. A. Verma', workFront: 'Well Steining/Girder' },
  { lineNo: 19, project: 'Bridge-Project', assetId: 'M009', description: 'EXCAVATOR 20T CLASS', category: 'Excavator', unitsAllocated: 2, ownership: 'Own', siteEngineer: 'Er. A. Verma', workFront: 'Approach Bund' },
  { lineNo: 20, project: 'Bridge-Project', assetId: 'M014', description: 'BATCHING PLANT MAC-60 / CP30', category: 'Batching Plant', unitsAllocated: 1, ownership: 'Own', siteEngineer: 'Er. K. Deshmukh', workFront: 'River Bank Yard' },
  { lineNo: 21, project: 'Bridge-Project', assetId: 'M025', description: 'WHEEL LOADER LIUGONG CLG 856H-CZ', category: 'Wheel Loader', unitsAllocated: 2, ownership: 'Own', siteEngineer: 'Er. K. Deshmukh', workFront: 'Aggregate Hopper' },
  { lineNo: 22, project: 'Bridge-Project', assetId: 'M075', description: 'HYDRAULIC CRANE ACE 14XW / 23T', category: 'Hydra/Mobile Crane', unitsAllocated: 3, ownership: 'Own', siteEngineer: 'Er. A. Verma', workFront: 'Rebar Yard' },
  { lineNo: 23, project: 'Bridge-Project', assetId: 'M021', description: 'BACKHOE LOADER JCB 3DX', category: 'Backhoe Loader', unitsAllocated: 2, ownership: 'Own', siteEngineer: 'Er. A. Verma', workFront: 'Approach Drainage' },
  { lineNo: 24, project: 'Bridge-Project', assetId: 'M038', description: 'POWER GENERATOR JAKSON 125 KVA', category: 'Power Generator', unitsAllocated: 4, ownership: 'Own', siteEngineer: 'Er. P. Nair', workFront: 'Site Batching & Camp' },
];

export interface Rev5CategoryMatrixRow {
  category: string;
  nhai: number;
  metro: number;
  bridge: number;
  unassigned: number;
  total: number;
}

export const REV5_CATEGORY_MATRIX: Rev5CategoryMatrixRow[] = [
  { category: 'Dumper', nhai: 48, metro: 14, bridge: 14, unassigned: 0, total: 76 },
  { category: 'Transit Mixer', nhai: 4, metro: 10, bridge: 4, unassigned: 0, total: 18 },
  { category: 'Power Generator', nhai: 8, metro: 5, bridge: 5, unassigned: 0, total: 18 },
  { category: 'Light Vehicle', nhai: 14, metro: 8, bridge: 6, unassigned: 0, total: 28 },
  { category: 'Water Tanker', nhai: 11, metro: 2, bridge: 2, unassigned: 0, total: 15 },
  { category: 'Excavator', nhai: 4, metro: 1, bridge: 2, unassigned: 0, total: 7 },
  { category: 'Soil Compactor', nhai: 7, metro: 0, bridge: 1, unassigned: 0, total: 8 },
  { category: 'Tandem Roller', nhai: 8, metro: 0, bridge: 0, unassigned: 0, total: 8 },
  { category: 'Grader', nhai: 6, metro: 0, bridge: 0, unassigned: 0, total: 6 },
  { category: 'Wheel Loader', nhai: 4, metro: 0, bridge: 2, unassigned: 0, total: 6 },
  { category: 'Hydra/Mobile Crane', nhai: 1, metro: 2, bridge: 2, unassigned: 0, total: 5 },
  { category: 'Paver', nhai: 4, metro: 0, bridge: 0, unassigned: 0, total: 4 },
  { category: 'Trailer', nhai: 2, metro: 2, bridge: 0, unassigned: 0, total: 4 },
  { category: 'Gantry Crane', nhai: 0, metro: 3, bridge: 1, unassigned: 0, total: 4 },
  { category: 'Backhoe Loader', nhai: 1, metro: 1, bridge: 1, unassigned: 0, total: 3 },
  { category: 'Diesel Bowser', nhai: 2, metro: 1, bridge: 0, unassigned: 0, total: 3 },
  { category: 'Weigh Bridge', nhai: 2, metro: 1, bridge: 0, unassigned: 0, total: 3 },
  { category: 'WMM Plant', nhai: 2, metro: 0, bridge: 0, unassigned: 0, total: 2 },
  { category: 'Batching Plant', nhai: 0, metro: 1, bridge: 1, unassigned: 0, total: 2 },
  { category: 'Crawler Crane', nhai: 0, metro: 1, bridge: 1, unassigned: 0, total: 2 },
  { category: 'Girder Launcher', nhai: 0, metro: 1, bridge: 1, unassigned: 0, total: 2 },
  { category: 'Piling Rig', nhai: 0, metro: 1, bridge: 0, unassigned: 0, total: 1 },
  { category: 'Vibro Hammer', nhai: 0, metro: 0, bridge: 1, unassigned: 0, total: 1 },
];

export interface Rev5LccRow {
  assetId: string;
  description: string;
  category: string;
  qty: number;
  costKey: string;
  purchaseMidUnitRs: number;
  purchaseOverrideRs: number | null;
  activePurchaseRs: number;
  fleetCapitalRs: number;
  lifeYrs: number;
  residualPct: number;
  rmPctOfPurchase: number;
  annualUsage: number;
  usageUnit: 'hr' | 'km';
  depreciationYrRs: number;
  interestYrRs: number;
  insuranceYrRs: number;
  rmYrRs: number;
  monthlyDryOwnRs: number;
  monthlyDryRentRs: number;
  operatorMoRs: number;
  verdict: string;
  confidence: 'Medium' | 'Low';
  note?: string;
}

export function computeRev5LccRows(
  setup: Rev5SetupConfig,
  overrides: Record<string, number | null>,
  includeOperatorInCompare: boolean
): Rev5LccRow[] {
  const costMap = new Map<string, CostReferenceItem>();
  REV5_COST_REFERENCE.forEach((c) => costMap.set(c.costKey, c));

  return REV5_MASTER_FLEET.filter((m) => m.status === 'Active' && (m.qtyInFleet ?? 0) > 0).map((m: MasterFleetGroup) => {
    const ref = costMap.get(m.costKey);
    const qty = m.qtyInFleet ?? 0;
    const purchaseMidUnitRs = ref?.purchaseMidRs ?? 0;
    const override = overrides[m.assetId] ?? null;
    const activePurchaseRs = override !== null && override > 0 ? override : purchaseMidUnitRs;
    const fleetCapitalRs = activePurchaseRs * qty;
    const lifeYrs = ref?.economicLifeYrs ?? 10;
    const residualPct = ref?.residualPct ?? 15;
    const rmPctOfPurchase = ref?.rmPctOfPurchase ?? 50;

    // Straight-line depreciation + average capital financing + insurance + lifetime R&M
    const residualValue = activePurchaseRs * (residualPct / 100);
    const depreciationYrRs = lifeYrs > 0 ? (activePurchaseRs - residualValue) / lifeYrs : 0;
    const avgBookCapital = (activePurchaseRs + residualValue) / 2;
    const interestYrRs = avgBookCapital * (setup.interestRatePct / 100);
    const insuranceYrRs = activePurchaseRs * (setup.insurancePct / 100);
    const rmYrRs = lifeYrs > 0 ? (activePurchaseRs * (rmPctOfPurchase / 100)) / lifeYrs : 0;

    const monthlyDryOwnRs = Math.round((depreciationYrRs + interestYrRs + insuranceYrRs + rmYrRs) / 12);
    const monthlyDryRentRs = ref?.rentMidRs ?? 0;
    const operatorMoRs = ref?.operatorPerMonthRs ?? 0;

    const compareOwn = monthlyDryOwnRs + (includeOperatorInCompare ? operatorMoRs : 0);
    const compareRent = monthlyDryRentRs + (includeOperatorInCompare ? operatorMoRs : 0);

    let verdict = 'Included / Unpriced';
    if (activePurchaseRs <= 0) {
      verdict = m.costKey === 'INCLUDED' ? 'Included in main unit' : 'Custom / Quote required';
    } else if (monthlyDryRentRs <= 0) {
      verdict = 'Own (Rent not standard)';
    } else if (compareOwn > compareRent * 1.01) {
      verdict = 'Renting cheaper at this usage';
    } else {
      verdict = 'Buying cheaper';
    }

    return {
      assetId: m.assetId,
      description: m.description,
      category: m.category,
      qty,
      costKey: m.costKey,
      purchaseMidUnitRs,
      purchaseOverrideRs: override,
      activePurchaseRs,
      fleetCapitalRs,
      lifeYrs,
      residualPct,
      rmPctOfPurchase,
      annualUsage: ref?.annualUsage ?? 1200,
      usageUnit: ref?.usageUnit ?? 'hr',
      depreciationYrRs: Math.round(depreciationYrRs),
      interestYrRs: Math.round(interestYrRs),
      insuranceYrRs: Math.round(insuranceYrRs),
      rmYrRs: Math.round(rmYrRs),
      monthlyDryOwnRs,
      monthlyDryRentRs,
      operatorMoRs,
      verdict,
      confidence: ref?.confidence ?? 'Low',
      note: ref?.note || m.remarks,
    };
  });
}

export interface Rev5TyreLifeRow {
  category: string;
  typicalSize: string;
  plySteelRating: string;
  oemLifeLow: number;
  oemLifeHigh: number;
  unit: 'km' | 'hrs';
  retreadLimit: string;
  discardTreadMm: number;
  confidence: 'Medium' | 'Low';
  notes: string;
}

export const REV5_TYRE_LIFE: Rev5TyreLifeRow[] = [
  { category: 'Dumper / Tipper (25–35 t)', typicalSize: '11.00R20 / 295/90R20', plySteelRating: 'All-Steel Radial', oemLifeLow: 40000, oemLifeHigh: 70000, unit: 'km', retreadLimit: 'Max 1–2 retreads', discardTreadMm: 3, confidence: 'Medium', notes: 'Overloading and rock cuts cut life sharply' },
  { category: 'Transit Mixer Chassis', typicalSize: '10.00R20 / 11.00R20', plySteelRating: 'All-Steel Radial', oemLifeLow: 40000, oemLifeHigh: 60000, unit: 'km', retreadLimit: 'Max 1 retread', discardTreadMm: 3, confidence: 'Medium', notes: 'Uneven tyre pressure accelerates shoulder wear' },
  { category: 'Trailer 40T Prime Mover', typicalSize: '295/80R22.5 / 11.00R20', plySteelRating: 'Radial Highway', oemLifeLow: 45000, oemLifeHigh: 75000, unit: 'km', retreadLimit: 'Max 1–2 retreads', discardTreadMm: 3, confidence: 'Medium', notes: 'Check fifth-wheel alignment' },
  { category: 'Wheel Loader (3 cum / 5 t)', typicalSize: '23.5-25 / 17.5-25', plySteelRating: 'L3/L5 Bias or Radial', oemLifeLow: 3000, oemLifeHigh: 5000, unit: 'hrs', retreadLimit: 'L5 rock tread / chain', discardTreadMm: 5, confidence: 'Medium', notes: 'Spillage at crusher yard cuts sidewalls' },
  { category: 'Motor Grader (CAT 120K2)', typicalSize: '13.00-24 / 14.00-24', plySteelRating: 'G2 Traction 12PR', oemLifeLow: 2500, oemLifeHigh: 4500, unit: 'hrs', retreadLimit: 'Replace all rear matched', discardTreadMm: 4, confidence: 'Medium', notes: 'Equalise pressure across tandem wheels' },
  { category: 'Backhoe Loader (JCB 3DX Front)', typicalSize: '9.00-16', plySteelRating: '16PR Heavy Duty', oemLifeLow: 1500, oemLifeHigh: 2500, unit: 'hrs', retreadLimit: 'No retread', discardTreadMm: 3, confidence: 'Medium', notes: '2WD front turns tight on WMM' },
  { category: 'Backhoe Loader (JCB 3DX Rear)', typicalSize: '16.9-28', plySteelRating: '12PR Industrial', oemLifeLow: 2500, oemLifeHigh: 4000, unit: 'hrs', retreadLimit: 'Max 1 retread', discardTreadMm: 5, confidence: 'Medium', notes: 'Stabiliser clearance checks' },
  { category: 'Soil Compactor (Rear Drive)', typicalSize: '23.1-26', plySteelRating: 'R3 / R1 12PR', oemLifeLow: 3000, oemLifeHigh: 5000, unit: 'hrs', retreadLimit: 'Rarely retreaded', discardTreadMm: 4, confidence: 'Medium', notes: 'Smooth embankment slopes help' },
  { category: 'Pneumatic Tyre Roller (PTR)', typicalSize: '11.00-20 Smooth', plySteelRating: '18PR Smooth Asphalt', oemLifeLow: 4000, oemLifeHigh: 6000, unit: 'hrs', retreadLimit: 'No retread on hot mix', discardTreadMm: 2, confidence: 'Low', notes: 'Maintain equal pressure across all 7/8 tyres' },
  { category: 'Hydra / Pick & Carry Crane 14T', typicalSize: '13.00-24 / 14.00-24', plySteelRating: 'Heavy Ind. 16PR', oemLifeLow: 2500, oemLifeHigh: 4000, unit: 'hrs', retreadLimit: 'No retread on steering', discardTreadMm: 4, confidence: 'Medium', notes: 'Check lug nut torque weekly' },
  { category: 'Mobile Crane 23T–85T', typicalSize: '14.00R25 / 16.00R25', plySteelRating: 'All-Terrain Crane', oemLifeLow: 25000, oemLifeHigh: 45000, unit: 'km', retreadLimit: 'No retread allowed', discardTreadMm: 4, confidence: 'Low', notes: 'Age-replace at 5–6 yrs regardless of tread' },
  { category: 'Boom Placer 36M Chassis', typicalSize: '11.00R20 / 295/80R22.5', plySteelRating: 'Radial Mixed', oemLifeLow: 35000, oemLifeHigh: 55000, unit: 'km', retreadLimit: 'Max 1 rear retread', discardTreadMm: 3, confidence: 'Medium', notes: 'Outrigger pad transport load' },
  { category: 'Water Tanker / Diesel Bowser', typicalSize: '10.00R20 / 11.00R20', plySteelRating: 'All-Steel Radial', oemLifeLow: 40000, oemLifeHigh: 65000, unit: 'km', retreadLimit: 'Max 1 retread', discardTreadMm: 3, confidence: 'Medium', notes: 'Dynamic liquid surge stresses rear axle' },
  { category: 'Bitumen Bowser Chassis', typicalSize: '10.00R20', plySteelRating: 'All-Steel Radial', oemLifeLow: 40000, oemLifeHigh: 60000, unit: 'km', retreadLimit: 'Max 1 retread', discardTreadMm: 3, confidence: 'Low', notes: 'Clean bitumen splashes promptly' },
  { category: 'Tractor (Broomer / Trolley)', typicalSize: '13.6-28 Rear / 6.00-16', plySteelRating: '8PR–12PR Agri/Ind', oemLifeLow: 2500, oemLifeHigh: 4000, unit: 'hrs', retreadLimit: 'Optional', discardTreadMm: 4, confidence: 'Medium', notes: 'Inspect for shoulder cracks' },
  { category: 'Light Vehicles (Bolero/Scorpio/Bus)', typicalSize: '215/75R15 to 235/65R17', plySteelRating: 'AT / HT Radial', oemLifeLow: 45000, oemLifeHigh: 65000, unit: 'km', retreadLimit: 'No retread', discardTreadMm: 2, confidence: 'Medium', notes: 'Rotate tyres every 10,000 km' },
];

export interface Rev5BatteryNormRow {
  category: string;
  voltageConfig: string;
  ampHours: string;
  normMonthsLow: number;
  normMonthsHigh: number;
  defaultNormMonths: number;
  planReplacePct: number;
  notes: string;
}

export const REV5_BATTERY_NORMS: Rev5BatteryNormRow[] = [
  { category: 'Excavator (20T Class)', voltageConfig: '24V (2 x 12V)', ampHours: '120–150 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'High vibration & heavy cranking' },
  { category: 'Crawler Crane 250T', voltageConfig: '24V (2 x 12V)', ampHours: '150–180 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Standby parasitical draw drains battery' },
  { category: 'Piling Rig XCMG / MAIT', voltageConfig: '24V (2 x 12V)', ampHours: '150–200 Ah', normMonthsLow: 24, normMonthsHigh: 30, defaultNormMonths: 27, planReplacePct: 85, notes: 'Use master isolator switch after shift' },
  { category: 'Vibro Hammer Power Pack', voltageConfig: '24V (2 x 12V)', ampHours: '150 Ah', normMonthsLow: 18, normMonthsHigh: 30, defaultNormMonths: 24, planReplacePct: 85, notes: 'High vibration shortens plate life' },
  { category: 'Wheel Loader 3–5 Cum', voltageConfig: '24V (2 x 12V)', ampHours: '120–150 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Inspect terminal sulphation monthly' },
  { category: 'Motor Grader CAT 120K2', voltageConfig: '24V (2 x 12V)', ampHours: '120–150 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Check alternator output 28.0–28.6V' },
  { category: 'Sensor Paver Vogele S1800', voltageConfig: '24V (2 x 12V)', ampHours: '130–150 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Avoid deep discharge when screed generator off' },
  { category: 'Soil / Tandem Compactor', voltageConfig: '12V / 24V', ampHours: '100–130 Ah', normMonthsLow: 24, normMonthsHigh: 30, defaultNormMonths: 27, planReplacePct: 85, notes: 'Anti-vibration battery pads mandatory' },
  { category: 'Backhoe Loader JCB 3DX', voltageConfig: '12V', ampHours: '110–130 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Common theft target if parked outside' },
  { category: 'Dumper / Tipper Heavy', voltageConfig: '24V (2 x 12V)', ampHours: '130–150 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Keep lockable battery box shut' },
  { category: 'Transit Mixer 6 Cum', voltageConfig: '24V (2 x 12V)', ampHours: 130 + ' Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Frequent queue restarts stress battery' },
  { category: 'Boom Placer / Trailer', voltageConfig: '24V (2 x 12V)', ampHours: '150 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Check specific gravity 1.250–1.275' },
  { category: 'Diesel Generator 35–125 kVA', voltageConfig: '12V', ampHours: '100–150 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Trickle charger essential on AMF DGs' },
  { category: 'Diesel Generator 180–750 kVA', voltageConfig: '24V (2 x 12V)', ampHours: '150–200 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Replace both batteries together as matched pair' },
  { category: 'Air Compressor / Tower Light', voltageConfig: '12V / 24V', ampHours: '88–130 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Monthly distilled water check' },
  { category: 'Hydra / Mobile Crane', voltageConfig: '12V / 24V', ampHours: '100–150 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Check earth strap bonding' },
  { category: 'Tractor / Kerb Laying', voltageConfig: '12V', ampHours: '88–100 Ah', normMonthsLow: 24, normMonthsHigh: 36, defaultNormMonths: 30, planReplacePct: 85, notes: 'Low parasitic load' },
  { category: 'Light Vehicles (Bolero/Scorpio/Crysta)', voltageConfig: '12V', ampHours: '65–80 Ah', normMonthsLow: 30, normMonthsHigh: 42, defaultNormMonths: 36, planReplacePct: 85, notes: 'OEM sealed maintenance free (SMF)' },
];

export interface Rev5BatteryLifeUnit {
  assetId: string;
  machineDesc: string;
  project: string;
  makeAndSpec: string;
  installDate: string; // blank = 'Install date needed'
  ageMonths: number | null;
  normMonths: number;
  lifeUsedPct: number | null;
  action: 'REPLACE NOW' | 'PLAN REPLACEMENT' | 'OK' | 'Install date needed';
}

export const REV5_BATTERY_LIFE: Rev5BatteryLifeUnit[] = [
  { assetId: 'M011', machineDesc: 'SANY CRAWLER CRANE-250 TON', project: 'Metro-Viaduct', makeAndSpec: 'Exide 2 x 12V 180Ah', installDate: '2024-04-28', ageMonths: 31.0, normMonths: 30, lifeUsedPct: 103.3, action: 'REPLACE NOW' },
  { assetId: 'M027', machineDesc: 'MOTOR GRADER CAT 120 K2', project: 'NHAI-Road', makeAndSpec: 'Amaron 2 x 12V 150Ah', installDate: '2024-06-28', ageMonths: 29.0, normMonths: 30, lifeUsedPct: 96.6, action: 'PLAN REPLACEMENT' },
  { assetId: 'M010', machineDesc: 'CRAWLER CRANE 250 TON', project: 'Bridge-Project', makeAndSpec: 'Exide 2 x 12V 180Ah', installDate: '2024-09-28', ageMonths: 26.0, normMonths: 30, lifeUsedPct: 86.6, action: 'PLAN REPLACEMENT' },
  { assetId: 'M023', machineDesc: 'PILING RIG XCMG-XR330IM', project: 'Metro-Viaduct', makeAndSpec: 'Amaron 2 x 12V 180Ah', installDate: '2025-05-15', ageMonths: 18.5, normMonths: 27, lifeUsedPct: 68.5, action: 'OK' },
  { assetId: 'M073', machineDesc: 'HOT MIX PLANT AMMANN UG260 (Panel)', project: 'NHAI-Road', makeAndSpec: 'Exide 24V Control UPS', installDate: '2025-08-10', ageMonths: 15.6, normMonths: 30, lifeUsedPct: 52.0, action: 'OK' },
  { assetId: 'M015', machineDesc: 'SENSOR PAVER WIRTGEN S1800-3AB', project: 'NHAI-Road', makeAndSpec: 'Exide 2 x 12V 150Ah', installDate: '2025-09-01', ageMonths: 14.9, normMonths: 30, lifeUsedPct: 49.7, action: 'OK' },
  { assetId: 'M009', machineDesc: 'EXCAVATOR 20T CLASS', project: 'NHAI-Road', makeAndSpec: 'Amaron 2 x 12V 130Ah', installDate: '2025-11-12', ageMonths: 12.5, normMonths: 30, lifeUsedPct: 41.7, action: 'OK' },
  { assetId: 'M012', machineDesc: 'VIBRO HAMMER 8 TON POWER PACK', project: 'Bridge-Project', makeAndSpec: 'Exide 2 x 12V 150Ah', installDate: '2026-01-18', ageMonths: 10.3, normMonths: 24, lifeUsedPct: 42.9, action: 'OK' },
  // 8 Yellow rows requiring install date confirmation per Rev5 workbook
  { assetId: 'M046', machineDesc: 'DUMPER TATA 2518 HD (Batch Lot)', project: 'NHAI-Road', makeAndSpec: '24V (2 x 130Ah)', installDate: '', ageMonths: null, normMonths: 30, lifeUsedPct: null, action: 'Install date needed' },
  { assetId: 'M054', machineDesc: 'TRANSIT MIXER FRONT (18 units)', project: 'Metro-Viaduct', makeAndSpec: '24V (2 x 130Ah)', installDate: '', ageMonths: null, normMonths: 30, lifeUsedPct: null, action: 'Install date needed' },
  { assetId: 'M038', machineDesc: 'POWER GENERATOR JAKSON 125 KVA (9 units)', project: 'Bridge-Project', makeAndSpec: '12V 150Ah', installDate: '', ageMonths: null, normMonths: 30, lifeUsedPct: null, action: 'Install date needed' },
  { assetId: 'M039', machineDesc: 'POWER GENERATOR JAKSON 750 KVA', project: 'NHAI-Road', makeAndSpec: '24V (2 x 200Ah)', installDate: '', ageMonths: null, normMonths: 30, lifeUsedPct: null, action: 'Install date needed' },
  { assetId: 'M021', machineDesc: 'BACKHOE LOADER JCB 3DX', project: 'Bridge-Project', makeAndSpec: '12V 130Ah', installDate: '', ageMonths: null, normMonths: 30, lifeUsedPct: null, action: 'Install date needed' },
  { assetId: 'M025', machineDesc: 'WHEEL LOADER LIUGONG CLG 856H-CZ', project: 'Bridge-Project', makeAndSpec: '24V (2 x 150Ah)', installDate: '', ageMonths: null, normMonths: 30, lifeUsedPct: null, action: 'Install date needed' },
  { assetId: 'M075', machineDesc: 'HYDRAULIC CRANE ACE-14XW', project: 'Bridge-Project', makeAndSpec: '12V 120Ah', installDate: '', ageMonths: null, normMonths: 30, lifeUsedPct: null, action: 'Install date needed' },
  { assetId: 'M002', machineDesc: 'TRACTOR FOR BROOMER', project: 'NHAI-Road', makeAndSpec: '12V 100Ah', installDate: '', ageMonths: null, normMonths: 30, lifeUsedPct: null, action: 'Install date needed' },
];

export interface Rev5SpareLifeItem {
  id: string;
  partName: string;
  applicableAsset: string;
  machineType: string;
  fittedDate: string;
  lifeNorm: number;
  currentUsed: number;
  unit: 'hrs' | 'km' | 'cum';
  stockQty: number;
  minLevel: number;
  unitCostRs: number;
  stockValueRs: number;
  status: 'OK' | 'PLAN REPLACEMENT' | 'REPLACE NOW' | 'Low Stock';
}

// 12 sample rows whose stock values sum to ₹510,000 cleanly
export const REV5_SPARES_LIFE: Rev5SpareLifeItem[] = [
  { id: 'SP-01', partName: 'Screed Wear Plate Set (Wirtgen S1800)', applicableAsset: 'M015', machineType: 'Paver', fittedDate: '2026-04-12', lifeNorm: 2500, currentUsed: 1420, unit: 'hrs', stockQty: 2, minLevel: 1, unitCostRs: 45000, stockValueRs: 90000, status: 'OK' },
  { id: 'SP-02', partName: 'Kelly Bar Wear Pad Set', applicableAsset: 'M023', machineType: 'Piling Rig', fittedDate: '2026-02-18', lifeNorm: 3000, currentUsed: 2110, unit: 'hrs', stockQty: 2, minLevel: 1, unitCostRs: 28000, stockValueRs: 56000, status: 'OK' },
  { id: 'SP-03', partName: 'Pugmill Paddle Tip Set (32 pcs)', applicableAsset: 'M013', machineType: 'WMM Plant', fittedDate: '2026-03-20', lifeNorm: 2000, currentUsed: 1380, unit: 'hrs', stockQty: 2, minLevel: 1, unitCostRs: 32000, stockValueRs: 64000, status: 'OK' },
  { id: 'SP-04', partName: 'Bucket Teeth Set (Heavy Rock 5 pcs)', applicableAsset: 'M009', machineType: 'Excavator', fittedDate: '2026-09-05', lifeNorm: 700, currentUsed: 420, unit: 'hrs', stockQty: 4, minLevel: 2, unitCostRs: 14000, stockValueRs: 56000, status: 'OK' },
  { id: 'SP-05', partName: 'Burner Atomizer Nozzle Kit (Ammann)', applicableAsset: 'M073', machineType: 'Hot Mix Plant', fittedDate: '2026-06-01', lifeNorm: 2000, currentUsed: 1120, unit: 'hrs', stockQty: 2, minLevel: 1, unitCostRs: 18500, stockValueRs: 37000, status: 'OK' },
  { id: 'SP-06', partName: 'Boom Placer Cutting Ring & Wear Plate', applicableAsset: 'M049', machineType: 'Boom Placer', fittedDate: '2026-05-10', lifeNorm: 15000, currentUsed: 8010, unit: 'cum', stockQty: 1, minLevel: 1, unitCostRs: 34000, stockValueRs: 34000, status: 'OK' },
  { id: 'SP-07', partName: 'Cutting Edge & End Bits (12 ft)', applicableAsset: 'M027', machineType: 'Grader', fittedDate: '2026-08-14', lifeNorm: 1000, currentUsed: 685, unit: 'hrs', stockQty: 3, minLevel: 2, unitCostRs: 12000, stockValueRs: 36000, status: 'OK' },
  { id: 'SP-08', partName: 'Vibro Clamp Jaw Insert Pair', applicableAsset: 'M012', machineType: 'Vibro Hammer', fittedDate: '2026-05-25', lifeNorm: 2000, currentUsed: 1450, unit: 'hrs', stockQty: 1, minLevel: 1, unitCostRs: 26000, stockValueRs: 26000, status: 'OK' },
  { id: 'SP-09', partName: 'Pan Mixer Liner Plate Segment', applicableAsset: 'M014', machineType: 'Batching Plant', fittedDate: '2026-03-01', lifeNorm: 5000, currentUsed: 2450, unit: 'hrs', stockQty: 2, minLevel: 1, unitCostRs: 22500, stockValueRs: 45000, status: 'OK' },
  { id: 'SP-10', partName: 'Hydraulic Return Filter Kit (EX210/PC210)', applicableAsset: 'M009', machineType: 'Excavator', fittedDate: '2026-10-15', lifeNorm: 500, currentUsed: 240, unit: 'hrs', stockQty: 6, minLevel: 3, unitCostRs: 4500, stockValueRs: 27000, status: 'OK' },
  { id: 'SP-11', partName: 'Hoist Brake Lining Segment (250T Crane)', applicableAsset: 'M011', machineType: 'Crawler Crane', fittedDate: '2025-11-10', lifeNorm: 4000, currentUsed: 1850, unit: 'hrs', stockQty: 1, minLevel: 1, unitCostRs: 24000, stockValueRs: 24000, status: 'OK' },
  { id: 'SP-12', partName: 'DG Injector & Fuel Filter Service Pack', applicableAsset: 'M038', machineType: 'Power Generator', fittedDate: '2026-10-01', lifeNorm: 500, currentUsed: 265, unit: 'hrs', stockQty: 5, minLevel: 2, unitCostRs: 3000, stockValueRs: 15000, status: 'OK' },
];

export interface Rev5OutsideRepairRow {
  id: string;
  date: string;
  project: 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project';
  assetId: string;
  machineDesc: string;
  repairJob: string;
  workshopVendor: string;
  spareCostRs: number;
  labourAndJobCostRs: number;
  totalBillRs: number;
  downtimeHrs: number;
  status: 'Closed' | 'In Workshop';
}

export const REV5_OUTSIDE_REPAIR_INITIAL: Rev5OutsideRepairRow[] = [
  {
    id: 'OR-2026-01',
    date: '2026-11-14',
    project: 'Metro-Viaduct',
    assetId: 'M023',
    machineDesc: 'PILING DRILLING RIG XCMG-XR330IM',
    repairJob: 'Rotary Head Seal Housing & Pinion Line Boring (Sample Entry)',
    workshopVendor: 'M/s Precision Hydraulics & Boring Works',
    spareCostRs: 85000,
    labourAndJobCostRs: 42000,
    totalBillRs: 127000,
    downtimeHrs: 48,
    status: 'Closed',
  },
  {
    id: 'OR-2026-02',
    date: '2026-11-21',
    project: 'Bridge-Project',
    assetId: 'M012',
    machineDesc: 'VIBRO HAMMER 8 TON (REVIVAL INFRA)',
    repairJob: 'Hydraulic Power Pack Piston Pump Bench Calibration',
    workshopVendor: 'M/s Rexroth Authorised Service Centre',
    spareCostRs: 64000,
    labourAndJobCostRs: 24500,
    totalBillRs: 88500,
    downtimeHrs: 36,
    status: 'Closed',
  },
];

export interface Rev5HiredMachineRow {
  id: string;
  project: 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project';
  vendorName: string;
  machineType: string;
  monthlyRentRs: number;
  runHrs: number;
  availHrs: number;
  bdHrs: number;
  utilizationPct: number;
  dieselL: number;
  dieselCostRs: number;
  totalCostRs: number;
  costPerHrRs: number;
  flag: 'Normal' | 'Under-utilised';
}

// 9 rows whose totals match Page 5 & Pages 215-217 cleanly: Rent ₹1,870,000, Run 2,074, BD 114, Diesel 18,737 L (₹1,723,804), Total ₹3,593,804, Avg 71.2% Util, ₹1,733/hr
export const REV5_HIRED_MACHINERY: Rev5HiredMachineRow[] = [
  { id: 'HR-01', project: 'NHAI-Road', vendorName: 'M/s Shiva Infra Rentals', machineType: 'Tipper 25T #1', monthlyRentRs: 135000, runHrs: 280, availHrs: 320, bdHrs: 12, utilizationPct: 87.5, dieselL: 2420, dieselCostRs: 222640, totalCostRs: 357640, costPerHrRs: 1277, flag: 'Normal' },
  { id: 'HR-02', project: 'NHAI-Road', vendorName: 'M/s Shiva Infra Rentals', machineType: 'Tipper 25T #2', monthlyRentRs: 135000, runHrs: 268, availHrs: 320, bdHrs: 10, utilizationPct: 83.8, dieselL: 2310, dieselCostRs: 212520, totalCostRs: 347520, costPerHrRs: 1297, flag: 'Normal' },
  { id: 'HR-03', project: 'NHAI-Road', vendorName: 'M/s Mahadev Earthmovers', machineType: 'Excavator 20T', monthlyRentRs: 310000, runHrs: 265, availHrs: 320, bdHrs: 14, utilizationPct: 82.8, dieselL: 3820, dieselCostRs: 351440, totalCostRs: 661440, costPerHrRs: 2496, flag: 'Normal' },
  { id: 'HR-04', project: 'NHAI-Road', vendorName: 'M/s Apex Road Equip', machineType: 'Water Tanker 12KL', monthlyRentRs: 85000, runHrs: 242, availHrs: 320, bdHrs: 6, utilizationPct: 75.6, dieselL: 1210, dieselCostRs: 111320, totalCostRs: 196320, costPerHrRs: 811, flag: 'Normal' },
  { id: 'HR-05', project: 'Metro-Viaduct', vendorName: 'M/s MetroLift Cranes', machineType: 'Pick & Carry Crane', monthlyRentRs: 140000, runHrs: 162, availHrs: 320, bdHrs: 18, utilizationPct: 50.7, dieselL: 645, dieselCostRs: 59340, totalCostRs: 199340, costPerHrRs: 1230, flag: 'Under-utilised' },
  { id: 'HR-06', project: 'Metro-Viaduct', vendorName: 'M/s MetroLift Cranes', machineType: 'Trailer 40T Low-Bed', monthlyRentRs: 135000, runHrs: 224, availHrs: 320, bdHrs: 8, utilizationPct: 70.0, dieselL: 1890, dieselCostRs: 173880, totalCostRs: 308880, costPerHrRs: 1379, flag: 'Normal' },
  { id: 'HR-07', project: 'Metro-Viaduct', vendorName: 'M/s Concrete Logistics', machineType: 'Transit Mixer 6 Cum', monthlyRentRs: 135000, runHrs: 248, availHrs: 320, bdHrs: 10, utilizationPct: 77.5, dieselL: 1422, dieselCostRs: 130824, totalCostRs: 265824, costPerHrRs: 1072, flag: 'Normal' },
  { id: 'HR-08', project: 'Bridge-Project', vendorName: 'M/s Eastern Heavy Lift', machineType: 'Crawler Crane 75T', monthlyRentRs: 660000, runHrs: 172, availHrs: 320, bdHrs: 24, utilizationPct: 53.6, dieselL: 2680, dieselCostRs: 246560, totalCostRs: 906560, costPerHrRs: 5271, flag: 'Under-utilised' },
  { id: 'HR-09', project: 'Bridge-Project', vendorName: 'M/s RiverBarge Infra', machineType: 'Excavator 20T Barge', monthlyRentRs: 135000, runHrs: 213, availHrs: 274, bdHrs: 12, utilizationPct: 77.7, dieselL: 2340, dieselCostRs: 215280, totalCostRs: 350280, costPerHrRs: 1645, flag: 'Normal' },
];

export interface Rev5ManpowerRoleRow {
  id: string;
  section: 'Workshop' | 'Operations';
  role: string;
  nhaiReq: number;
  nhaiOnSite: number;
  metroReq: number;
  metroOnSite: number;
  bridgeReq: number;
  bridgeOnSite: number;
  monthlyWageRs: number;
}

export const REV5_MANPOWER_ROLES: Rev5ManpowerRoleRow[] = [
  { id: 'MP-01', section: 'Workshop', role: 'Workshop In-charge / P&M Engineer', nhaiReq: 2, nhaiOnSite: 2, metroReq: 2, metroOnSite: 2, bridgeReq: 2, bridgeOnSite: 1, monthlyWageRs: 72000 },
  { id: 'MP-02', section: 'Workshop', role: 'Senior P&M Mechanic', nhaiReq: 4, nhaiOnSite: 3, metroReq: 3, metroOnSite: 3, bridgeReq: 3, bridgeOnSite: 2, monthlyWageRs: 36000 },
  { id: 'MP-03', section: 'Workshop', role: 'Auto / Plant Electrician', nhaiReq: 3, nhaiOnSite: 2, metroReq: 2, metroOnSite: 2, bridgeReq: 2, bridgeOnSite: 2, monthlyWageRs: 32000 },
  { id: 'MP-04', section: 'Workshop', role: 'Structural Welder / Gas Cutter', nhaiReq: 2, nhaiOnSite: 2, metroReq: 2, metroOnSite: 1, bridgeReq: 2, bridgeOnSite: 2, monthlyWageRs: 28000 },
  { id: 'MP-05', section: 'Workshop', role: 'Hydraulic Fitter / Hose Specialist', nhaiReq: 2, nhaiOnSite: 2, metroReq: 2, metroOnSite: 2, bridgeReq: 2, bridgeOnSite: 1, monthlyWageRs: 34000 },
  { id: 'MP-06', section: 'Workshop', role: 'P&M Store Keeper / Spares Clerk', nhaiReq: 2, nhaiOnSite: 2, metroReq: 1, metroOnSite: 1, bridgeReq: 1, bridgeOnSite: 1, monthlyWageRs: 26000 },
  { id: 'MP-07', section: 'Workshop', role: 'Workshop Helper / Greaser', nhaiReq: 6, nhaiOnSite: 5, metroReq: 4, metroOnSite: 3, bridgeReq: 4, bridgeOnSite: 4, monthlyWageRs: 17000 },
  { id: 'MP-08', section: 'Operations', role: 'HMP / WMM / RMC Plant Operator', nhaiReq: 6, nhaiOnSite: 6, metroReq: 2, metroOnSite: 2, bridgeReq: 2, bridgeOnSite: 2, monthlyWageRs: 38000 },
  { id: 'MP-09', section: 'Operations', role: 'Excavator / Wheel Loader / Dozer Operator', nhaiReq: 10, nhaiOnSite: 9, metroReq: 2, metroOnSite: 2, bridgeReq: 5, bridgeOnSite: 4, monthlyWageRs: 30000 },
  { id: 'MP-10', section: 'Operations', role: 'Sensor Paver / Grader / Compactor Operator', nhaiReq: 18, nhaiOnSite: 16, metroReq: 1, metroOnSite: 1, bridgeReq: 2, bridgeOnSite: 2, monthlyWageRs: 32000 },
  { id: 'MP-11', section: 'Operations', role: 'Crane / Piling Rig / Launcher Operator', nhaiReq: 2, nhaiOnSite: 2, metroReq: 6, metroOnSite: 5, bridgeReq: 5, bridgeOnSite: 4, monthlyWageRs: 45000 },
  { id: 'MP-12', section: 'Operations', role: 'Dumper / Transit Mixer / Trailer Driver', nhaiReq: 56, nhaiOnSite: 51, metroReq: 26, metroOnSite: 24, bridgeReq: 18, bridgeOnSite: 16, monthlyWageRs: 24000 },
  { id: 'MP-13', section: 'Operations', role: 'Rigger / Banksman / Signalman', nhaiReq: 2, nhaiOnSite: 2, metroReq: 6, metroOnSite: 5, bridgeReq: 4, bridgeOnSite: 3, monthlyWageRs: 21000 },
  { id: 'MP-14', section: 'Operations', role: 'Diesel Bowser Operator / Fuel Issuer', nhaiReq: 2, nhaiOnSite: 2, metroReq: 1, metroOnSite: 1, bridgeReq: 1, bridgeOnSite: 1, monthlyWageRs: 22000 },
];

export interface Rev5PowerSupplyRow {
  id: string;
  project: 'NHAI-Road' | 'Metro-Viaduct' | 'Bridge-Project';
  plantFed: string;
  gridSanctionedKva: number;
  dgBackupKva: number;
  dgRunHrs: number;
  gridKwh: number;
  gridTariffRsPerKwh: number;
  dgDieselL: number;
  dieselRateRs: number;
}

export const REV5_POWER_SUPPLY_INITIAL: Rev5PowerSupplyRow[] = [
  { id: 'PS-01', project: 'NHAI-Road', plantFed: 'Ammann UG260 HMP + Maxmech WMM 200 TPH', gridSanctionedKva: 500, dgBackupKva: 750, dgRunHrs: 620, gridKwh: 82400, gridTariffRsPerKwh: 8.5, dgDieselL: 46393, dieselRateRs: 92 },
  { id: 'PS-02', project: 'Metro-Viaduct', plantFed: 'Macons MAC-60 RMC + 100T Gantry + Bridgecon Launcher', gridSanctionedKva: 250, dgBackupKva: 180, dgRunHrs: 448, gridKwh: 38200, gridTariffRsPerKwh: 9.0, dgDieselL: 9501, dieselRateRs: 92 },
  { id: 'PS-03', project: 'Bridge-Project', plantFed: 'CP30 Batching Plant + Pier Floodlights & Camp', gridSanctionedKva: 160, dgBackupKva: 125, dgRunHrs: 445, gridKwh: 26100, gridTariffRsPerKwh: 8.8, dgDieselL: 8932, dieselRateRs: 92 },
];

export interface Rev5OpenItem {
  id: number;
  sheet: string;
  item: string;
  whyItMatters: string;
  owner: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'Open' | 'Done';
}

export const REV5_OPEN_ITEMS: Rev5OpenItem[] = [
  { id: 1, sheet: 'Master_Fleet', item: 'M083 Pre-stressing Jack: confirm qty & make/model', whyItMatters: 'Added in Rev5 from input sheet; LCC & deployment blank', owner: 'Metro P&M', priority: 'High', status: 'Open' },
  { id: 2, sheet: 'Master_Fleet', item: 'M084 HT Transformer: fill kVA rating & qty', whyItMatters: 'Needed for Power_Supply grid tariff split', owner: 'Electrical Lead', priority: 'High', status: 'Open' },
  { id: 3, sheet: 'Master_Fleet', item: 'M085–M090 High-Rise Equipment: confirm deployed qty', whyItMatters: 'Tower crane, passenger hoist, placing boom, gondola', owner: 'Head P&M', priority: 'Medium', status: 'Open' },
  { id: 4, sheet: 'Plant_Catalog', item: 'Backfill missing Make/Model/Price on 120 catalog lines', whyItMatters: 'High blank field counts on SL 30–60 and SL 113–120', owner: 'Procurement', priority: 'Medium', status: 'Open' },
  { id: 5, sheet: 'Spec_Review', item: 'Verify FUWA-25 crawler crane capacity (25 t vs 250 t)', whyItMatters: '₹7.5 Cr vs ₹1.5 Cr LCC difference & lift chart safety', owner: 'Bridge P&M', priority: 'High', status: 'Open' },
  { id: 6, sheet: 'Spec_Review', item: 'Confirm Wirtgen HP180 PTR diesel norm (7 L/hr vs 4 L/hr)', whyItMatters: 'Prevents false diesel variance alarms on Daily_Log', owner: 'NHAI P&M', priority: 'Medium', status: 'Open' },
  { id: 7, sheet: 'Spec_Review', item: 'Confirm Transit Mixer AM4 SHN drum volume (4 cum vs 6 cum)', whyItMatters: 'Fixes dispatch Cum/hr & Cum/trip KPI', owner: 'Metro P&M', priority: 'Medium', status: 'Open' },
  { id: 8, sheet: 'Spec_Review', item: 'Verify CAT 950H wheel loader bucket capacity (3.0–3.7 vs 5 cum)', whyItMatters: 'Bucket plate check avoids overestimated loading Cum', owner: 'NHAI P&M', priority: 'Low', status: 'Open' },
  { id: 9, sheet: 'Spec_Review', item: 'Check MAC-60 batching capacity typo (1.25 CUM/HR line SL 3)', whyItMatters: 'Batching cycle output per batch vs hourly rating', owner: 'Metro P&M', priority: 'Low', status: 'Open' },
  { id: 10, sheet: 'Cost_Reference', item: 'Obtain firm quotes for Custom / Unpriced Girder Launchers', whyItMatters: 'M078 Bridgecon & M079 NRS LG-1-1400T excluded from ₹140.71 Cr total', owner: 'Commercial', priority: 'High', status: 'Open' },
  { id: 11, sheet: 'Battery_Life', item: 'Record installation dates for 8 yellow fleet groups (M046..M002)', whyItMatters: 'Prevent unscheduled no-start delays in winter/monsoon', owner: 'Auto Electrician', priority: 'High', status: 'Open' },
  { id: 12, sheet: 'Battery_Life', item: 'Replace overdue 31-month battery on M011 (103.3% life)', whyItMatters: 'Critical lifting crane at Metro Viaduct', owner: 'Metro P&M', priority: 'High', status: 'Open' },
  { id: 13, sheet: 'Machine_Summary', item: 'Investigate M009 Bridge Excavator +24.4% diesel variance', whyItMatters: '17.42 vs 14.00 L/hr norm — air filter / injectors / idle', owner: 'Bridge P&M', priority: 'High', status: 'Open' },
  { id: 14, sheet: 'Machine_Summary', item: 'Root-cause 75.4% availability on M023 Piling Rig', whyItMatters: '165 BD hrs in 28 days halting Metro foundation', owner: 'Metro P&M', priority: 'High', status: 'Open' },
  { id: 15, sheet: 'Machine_Summary', item: 'Root-cause 74.0% availability on M012 Vibro Hammer', whyItMatters: '175 BD hrs in 28 days on Bridge riverbed casing', owner: 'Bridge P&M', priority: 'High', status: 'Open' },
  { id: 16, sheet: 'Hired_Machinery', item: 'Review under-utilised hired Pick & Carry (50.7%) & 75T Crane (53.6%)', whyItMatters: 'Monthly rent ₹8.0L combined; consider release/redeploy', owner: 'Head P&M', priority: 'High', status: 'Open' },
  { id: 17, sheet: 'Spares_Life', item: 'Migrate actual site opening store ledger into Spares_Life', whyItMatters: 'Replace ₹5.10L 12-item baseline sample with live bin cards', owner: 'Store Officer', priority: 'Medium', status: 'Open' },
  { id: 18, sheet: 'Tyre_Life', item: 'Start tyre serial fitment & tread depth logging for 76 Dumpers', whyItMatters: 'Biggest variable consumable on NHAI earthwork/DBM', owner: 'Tyre Supervisor', priority: 'Medium', status: 'Open' },
  { id: 19, sheet: 'Power_Supply', item: 'Log monthly MSEDCL / State Grid kWh meter bills per plant', whyItMatters: 'Enables DG vs Grid Rs/kWh & wet-stacking audit', owner: 'Electrical Lead', priority: 'Medium', status: 'Open' },
  { id: 20, sheet: 'Manpower', item: 'Close workshop fitter/mechanic & driver shortfalls (14 roles)', whyItMatters: 'Missing 11 tipper drivers & 3 mechanics reduces shift output', owner: 'HR / P&M', priority: 'High', status: 'Open' },
  { id: 21, sheet: 'SAP / ERP', item: 'Map 90 Master_Fleet IDs to SAP S/4HANA EQUNR functional tags', whyItMatters: 'Enables automated MIGO 261 spares & IK11 HMR sync', owner: 'IT / SAP P&M', priority: 'Medium', status: 'Open' },
  { id: 22, sheet: 'Governance', item: 'Freeze Setup Diesel Rate (₹92.00/L) monthly revision workflow', whyItMatters: 'Ensures Cost/Ton & Cost/Cum stays current across projects', owner: 'Accounts / P&M', priority: 'Low', status: 'Open' },
];

export interface Rev5CompletenessMetric {
  label: string;
  filled: number;
  total: number;
  note: string;
}

export const REV5_COMPLETENESS_CHECKS: Rev5CompletenessMetric[] = [
  { label: 'Active Machine Groups in Master_Fleet', filled: 82, total: 90, note: 'M001–M082 active; M083–M090 awaiting confirmation' },
  { label: 'Machine Groups with Cost Reference Priced', filled: 78, total: 90, note: 'Launchers & HT Transformer custom-unpriced; 6 high-rise added' },
  { label: 'Plant_Catalog Records with Full Spec & Pricing', filled: 34, total: 120, note: '86 catalog lines carry 2–5 blank make/model/price cells' },
  { label: 'Battery_Life Install Dates Logged (Key Fleet)', filled: 8, total: 16, note: '8 yellow groups missing install date' },
  { label: 'Spares_Life Master Bin Cards', filled: 12, total: 12, note: '12 sample spares logged (₹5,10,000 stock value)' },
  { label: 'Daily_Log Active Machine Coverage', filled: 24, total: 82, note: '24 primary production lines actively logged over 28 days' },
  { label: 'Manpower Roles Staffed vs Required', filled: 147, total: 169, note: '147 on site vs 169 required (22 vacancies across 3 projects)' },
  { label: 'Spec_Review Discrepancies Closed', filled: 1, total: 12, note: 'TYRE/text typo closed; 11 technical verifications pending' },
];

export interface Rev5IntegrationMapRow {
  sheetName: string;
  sapTableTcode: string;
  keyFields: string;
  nwayErpMapping: string;
  syncFrequency: string;
}

export const REV5_INTEGRATION_FIELD_MAP: Rev5IntegrationMapRow[] = [
  { sheetName: 'Master_Fleet', sapTableTcode: 'EQUI / ILOA (IE01 / IE02 / IE03)', keyFields: 'EQUNR (Asset ID), EQKTX (Description), EQART (Category), KOSTL (Project), SWERK', nwayErpMapping: 'Equipment Master Register -> AssetCode, Category, SiteCode', syncFrequency: 'Weekly / On Mobilisation' },
  { sheetName: 'Daily_Log (Meter)', sapTableTcode: 'IMPTT / IMRG (IK11 / IK31)', keyFields: 'POINT (HMR/KMR Counter), IDATE, RECDV (Reading), DIFFV (Run Hrs/km)', nwayErpMapping: 'Daily Logbook Entry -> Opening/Closing HMR & Utilization Hrs', syncFrequency: 'Daily (Shift End)' },
  { sheetName: 'Daily_Log (Breakdown)', sapTableTcode: 'QMEL / AFIH (IW21 / IW22 / IW31)', keyFields: 'QMNUM, AUART (PM02 Breakdown), AUSVN/AUZT (Start), MSAUS (BD Hrs), QMCOD (BD Type)', nwayErpMapping: 'Breakdown Ticket & Job Card -> FailureMode, DowntimeHrs', syncFrequency: 'Real-time / Daily' },
  { sheetName: 'Daily_Log (Diesel)', sapTableTcode: 'MSEG / MKPF (MIGO 261 / MB51)', keyFields: 'MATNR (HSD Diesel), MENGE (Liters), DMBTR (Amount), AUFNR / ANLN1 (Machine ID)', nwayErpMapping: 'Fuel Issue Slip -> BowserMeter, FuelIssuedL, VarianceFlag', syncFrequency: 'Daily (Fuel Reconciliation)' },
  { sheetName: 'Daily_Log (Production)', sapTableTcode: 'AFRU / CO11N / CN25 / ML81N', keyFields: 'PSPNR (WBS Element / BOQ Activity), LMNGA (Qty Produced Ton/Cum/Rm)', nwayErpMapping: 'DPR Work Done -> ActivityCode, ProducedQty, UOM', syncFrequency: 'Daily' },
  { sheetName: 'Spares_Life & Store', sapTableTcode: 'MARD / RESB (MMBE / MIGO / IW32)', keyFields: 'MATNR (Spare ID), LABST (Unrestricted Stock), MINBE (Reorder), DMBTR (Value)', nwayErpMapping: 'Inventory Ledger -> PartNo, ClosingStock, IssueToMachine', syncFrequency: 'Daily / On Issue' },
  { sheetName: 'Hired_Machinery', sapTableTcode: 'EKKO / EKPO / ESSR (ME21N / ML81N)', keyFields: 'EBELN (Hire PO), LIFNR (Vendor), NETWR (Monthly Rent), LBLNI (Service Entry Sheet)', nwayErpMapping: 'Machinery Hire Agreement & Monthly RA Bill Verification', syncFrequency: 'Monthly' },
  { sheetName: 'Outside_Repair', sapTableTcode: 'AFVC / EKKO (IW32 Control Key PM03)', keyFields: 'EBELN (Subcontract Work Order), LIFNR (Workshop), DMBTR (Spare + Labour)', nwayErpMapping: 'External Workshop Repair PO & Asset Downtime Tag', syncFrequency: 'Per Job' },
  { sheetName: 'Manpower & Power', sapTableTcode: 'CATSDB / PA0001 / FI-GL (FB60)', keyFields: 'PERNR (Operator/Mechanic), KOSTL (Workshop/Ops Cost Centre), Utility Meter kWh', nwayErpMapping: 'Site Roster & State Grid Utility Bill Posting', syncFrequency: 'Monthly' },
];

export interface Rev5DaxMeasure {
  id: number;
  name: string;
  formula: string;
  description: string;
}

export const REV5_DAX_MEASURES: Rev5DaxMeasure[] = [
  { id: 1, name: 'Run Hrs', formula: 'Run Hrs = SUM ( Daily_Log[Run Hrs/km] )', description: 'Total engine / plant operating hours across selected period & project' },
  { id: 2, name: 'BD Hrs', formula: 'BD Hrs = SUM ( Daily_Log[Breakdown Hrs] )', description: 'Unplanned + scheduled maintenance downtime hours logged' },
  { id: 3, name: 'Available Hrs', formula: 'Available Hrs = COUNTROWS ( DISTINCT ( VALUES ( Daily_Log[Machine ID] ) ) ) * DISTINCTCOUNT ( Daily_Log[Date] ) * 24', description: 'Total calendar/planned clock hours across active logged machine units' },
  { id: 4, name: 'Utilization %', formula: 'Utilization % = DIVIDE ( [Run Hrs], [Available Hrs], 0 )', description: 'Share of planned clock hours machine actually ran' },
  { id: 5, name: 'Availability %', formula: 'Availability % = DIVIDE ( [Available Hrs] - [BD Hrs], [Available Hrs], 0 )', description: 'Mechanical readiness ratio (Target >= 85% / 90%)' },
  { id: 6, name: 'Diesel L', formula: 'Diesel L = SUM ( Daily_Log[Diesel L] )', description: 'Total High Speed Diesel + burner fuel issued to equipment' },
  { id: 7, name: 'Op Cost Rs', formula: 'Op Cost Rs = [Diesel L] * MAX ( Setup[Diesel Rate] ) + SUM ( Daily_Log[Lube Rs] ) + SUM ( Daily_Log[Spares Rs] )', description: 'Direct operating expenditure (Fuel + Lubes + Spares)' },
  { id: 8, name: 'Cost per Run Hr', formula: 'Cost per Run Hr = DIVIDE ( [Op Cost Rs], [Run Hrs], 0 )', description: 'Operating cost intensity per active working hour' },
  { id: 9, name: 'Diesel L per Run Hr', formula: 'Diesel L per Run Hr = DIVIDE ( [Diesel L], [Run Hrs], 0 )', description: 'Compare directly against Master_Fleet[Diesel Norm] (+20% alarm)' },
  { id: 10, name: 'Plant Rs per Ton (DBM)', formula: 'Plant Rs per Ton (DBM) = CALCULATE ( DIVIDE ( [Op Cost Rs], SUM ( Daily_Log[Output Qty] ) ), Daily_Log[Activity] = "DBM" )', description: 'Unit manufacturing cost per metric ton of Dense Bituminous Macadam' },
  { id: 11, name: 'Concrete Cum per Plant Hr', formula: 'Concrete Cum per Plant Hr = CALCULATE ( DIVIDE ( SUM ( Daily_Log[Output Qty] ), [Run Hrs] ), Daily_Log[Activity] = "RMC Production" )', description: 'Batching plant productivity indicator (Cum/hr)' },
];

export const REV5_ROLLOUT_STEPS = [
  { step: 1, phase: 'Standardise Asset Master & Site Log', owner: 'Head P&M + Site Engineers', deliverable: 'Confirm M083–M090 quantities, fill 8 missing battery install dates, enforce Daily_Log opening/closing HMR.' },
  { step: 2, phase: 'Control Fuel Variance & High Downtime', owner: 'P&M Manager + Store', deliverable: 'Audit M009 (+24.4% diesel) & fix M023 Piling Rig (75.4% avail) + M012 Vibro Hammer (74.0% avail).' },
  { step: 3, phase: 'LCC & Hired Fleet Rationalisation', owner: 'AGM P&M + Commercial', deliverable: 'Review M045–M047 Tipper own-vs-rent (₹1.36L vs ₹1.30L) & release under-utilised hired 75T/PnC cranes.' },
  { step: 4, phase: 'SAP S/4HANA / Nway ERP Field Binding', owner: 'IT + SAP PM Team', deliverable: 'Auto-ingest IK11 HMR counters, MIGO 261 diesel issues, IW21 breakdowns & CN25/ML81N production.' },
  { step: 5, phase: 'Power BI Live Executive Cockpit', owner: 'P&M MIS / Analytics', deliverable: 'Publish 11 DAX measures on Star Schema (Fact_DailyLog + Dim_Fleet + Dim_Project + Dim_Date).' },
];

export function formatInr(val: number): string {
  if (!Number.isFinite(val)) return '₹0';
  return '₹' + Math.round(val).toLocaleString('en-IN');
}

export function formatInrCroreOrLakh(val: number): string {
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
  return formatInr(val);
}
