import React from 'react';
import {
  LayoutDashboard,
  Truck,
  Activity,
  Wrench,
  CalendarClock,
  AlertOctagon,
  Boxes,
  Fuel,
  Disc,
  BatteryCharging,
  DollarSign,
  TrendingUp,
  Gauge,
  CheckCircle2,
  BarChart3,
  FileSpreadsheet,
  FileText,
  GitBranch,
  ClipboardList,
  CheckSquare,
  FolderOpen,
  Bot,
  PieChart,
  Settings,
  ChevronLeft,
  ChevronRight,
  Mic,
  Compass,
  X,
  Wrench as WrenchLogo,
} from 'lucide-react';

interface SidebarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  breakdownCount?: number;
  overduePmCount?: number;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
  badge?: number;
  badgeColor?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onNavigate,
  isCollapsed,
  setIsCollapsed,
  isMobileOpen = false,
  onCloseMobile,
  breakdownCount = 3,
  overduePmCount = 3,
}) => {
  const navSections: NavSection[] = [
    {
      title: 'CONTROL DESK',
      items: [
        { id: 'dashboard', label: 'Main Dashboard', icon: LayoutDashboard },
        { id: 'equipment-master', label: 'Equipment Master', icon: Truck },
        { id: 'equipment-status', label: 'Equipment Status', icon: Activity },
      ],
    },
    {
      title: 'DIAGNOSTICS & AI',
      items: [
        { id: 'diagnostic', label: 'Technical Diagnostic', icon: Wrench, highlight: true },
        { id: 'ai-assistant', label: 'Plant & Machinery AI Chat', icon: Bot, highlight: true },
        { id: 'ai-voice', label: 'Gemini Live Voice Desk', icon: Mic, highlight: true },
      ],
    },
    {
      title: 'MAINTENANCE OPS',
      items: [
        { id: 'pm', label: 'Preventive Maintenance', icon: CalendarClock, badge: overduePmCount },
        { id: 'breakdown', label: 'Breakdown Management', icon: AlertOctagon, badge: breakdownCount, badgeColor: 'bg-red-500' },
        { id: 'rca', label: 'Root Cause Analysis (RCA)', icon: GitBranch },
        { id: 'job-card', label: 'Workshop Job Cards', icon: ClipboardList },
        { id: 'inspection', label: 'Daily Walkaround Inspection', icon: CheckSquare },
      ],
    },
    {
      title: 'FLEET ASSETS & STORES',
      items: [
        { id: 'spares', label: 'Spare Parts Inventory', icon: Boxes },
        { id: 'fuel', label: 'Fuel Management', icon: Fuel },
        { id: 'tyre', label: 'Tyre Management', icon: Disc },
        { id: 'battery', label: 'Battery Management', icon: BatteryCharging },
      ],
    },
    {
      title: 'METRICS & PERFORMANCE',
      items: [
        { id: 'bridge-pm-control', label: 'Bridge P&M Control & Economics', icon: Compass, highlight: true },
        { id: 'pm-automation-rev5', label: 'P&M Automation (Rev 5)', icon: FileSpreadsheet, highlight: true },
        { id: 'kpi', label: 'KPI Engine & Formulas', icon: BarChart3 },
        { id: 'productivity', label: 'Plant Productivity', icon: TrendingUp },
        { id: 'costing', label: 'Costing & Owned vs Hired', icon: DollarSign },
        { id: 'utilization', label: 'Utilization Analysis', icon: Gauge },
        { id: 'availability', label: 'Availability Analysis', icon: CheckCircle2 },
      ],
    },
    {
      title: 'REPORTING & REPOSITORY',
      items: [
        { id: 'dpr', label: 'Daily Plant Report (DPR)', icon: FileSpreadsheet },
        { id: 'monthly-report', label: 'Monthly P&M Report', icon: FileText },
        { id: 'management-reports', label: 'Management Reports', icon: PieChart },
        { id: 'documents', label: 'Document Desk (20 Folders)', icon: FolderOpen },
      ],
    },
    {
      title: 'SYSTEM',
      items: [
        { id: 'settings', label: 'Settings & Integrations', icon: Settings },
      ],
    },
  ];

  return (
    <>
      {/* Mobile / Tablet Dimmed Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary Navigation"
        className={`fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-800 bg-slate-950 transition-all duration-300 ease-out select-none lg:static lg:z-auto lg:max-w-none lg:translate-x-0 lg:shadow-none ${
          isMobileOpen
            ? 'translate-x-0 shadow-2xl shadow-black/60'
            : '-translate-x-full pointer-events-none lg:pointer-events-auto'
        } ${isCollapsed ? 'lg:w-16' : 'lg:w-64'}`}
      >
        {/* Mobile Drawer Header */}
        <div className="flex lg:hidden items-center justify-between border-b border-slate-800 px-3.5 py-3">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 text-slate-950 shadow-md shadow-amber-500/20">
              <WrenchLogo className="h-4 w-4 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-black tracking-wider text-white truncate">
                PLANT &amp; <span className="text-amber-400">MACHINERY</span>
              </p>
              <p className="text-[10px] text-slate-400 truncate">P&amp;M Control Desk</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation List */}
        <div className="flex-1 overflow-y-auto px-2 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-6">
          {navSections.map((section, idx) => (
            <div key={idx} className="space-y-1">
              <h3
                className={`px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 ${
                  isCollapsed ? 'lg:hidden' : ''
                }`}
              >
                {section.title}
              </h3>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = currentView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      title={isCollapsed ? item.label : undefined}
                      className={`group relative flex w-full items-center rounded-lg px-2.5 py-2.5 lg:py-2 text-xs font-semibold transition-all cursor-pointer ${
                        isActive
                          ? 'bg-amber-500/15 text-amber-400 font-bold shadow-sm'
                          : item.highlight
                          ? 'text-amber-200/90 hover:bg-slate-900 hover:text-amber-400'
                          : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-transform ${
                          isActive
                            ? 'text-amber-400 scale-110'
                            : item.highlight
                            ? 'text-amber-400/80'
                            : 'text-slate-400 group-hover:text-slate-200'
                        }`}
                      />

                      <span className={`ml-3 truncate ${isCollapsed ? 'lg:hidden' : ''}`}>
                        {item.label}
                      </span>

                      {/* Active Indicator Bar */}
                      {isActive && (
                        <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r bg-amber-400 shadow-md shadow-amber-500" />
                      )}

                      {/* Notification Badge */}
                      {item.badge !== undefined && item.badge > 0 && (
                        <span
                          className={`ml-auto rounded-full px-1.5 py-0.5 text-[10px] leading-none font-black text-white ${
                            item.badgeColor || 'bg-amber-600'
                          } ${isCollapsed ? 'lg:absolute lg:-top-1 lg:-right-1' : ''}`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Collapse Toggle Footer */}
        <div className="hidden lg:block border-t border-slate-800 p-2">
          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex w-full items-center justify-center rounded-lg bg-slate-900/80 py-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <div className="flex items-center space-x-2 text-xs font-medium">
                <ChevronLeft className="h-4 w-4" />
                <span>Collapse Sidebar</span>
              </div>
            )}
          </button>
        </div>
      </aside>
    </>
  );
};
