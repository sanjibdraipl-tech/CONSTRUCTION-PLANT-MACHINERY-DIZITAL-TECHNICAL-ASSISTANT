import React, { useState } from 'react';
import {
  Wrench,
  Search,
  Bell,
  Sparkles,
  Shield,
  Layers,
  MapPin,
  Truck,
  ChevronDown,
  Database,
  X,
  AlertTriangle,
  Mic,
  Menu,
  SlidersHorizontal,
} from 'lucide-react';
import { UserRole } from '../types';
import { PROJECTS, SITES } from '../data/mockData';

interface TopBarProps {
  selectedProject: string;
  setSelectedProject: (p: string) => void;
  selectedSite: string;
  setSelectedSite: (s: string) => void;
  selectedEquipmentId: string;
  setSelectedEquipmentId: (id: string) => void;
  equipmentList: { id: string; model: string; make: string }[];
  currentRole: UserRole;
  setCurrentRole: (r: UserRole) => void;
  onOpenSearch: () => void;
  onOpenAiDiagnostic: () => void;
  onOpenVoiceAgent: () => void;
  onOpenMobileMenu: () => void;
  criticalAlertCount: number;
  onNavigate: (view: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  selectedProject,
  setSelectedProject,
  selectedSite,
  setSelectedSite,
  selectedEquipmentId,
  setSelectedEquipmentId,
  equipmentList,
  currentRole,
  setCurrentRole,
  onOpenSearch,
  onOpenAiDiagnostic,
  onOpenVoiceAgent,
  onOpenMobileMenu,
  criticalAlertCount,
  onNavigate,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const hasActiveFilter =
    selectedProject !== 'ALL' || selectedSite !== 'ALL' || selectedEquipmentId !== 'ALL';

  const roles: UserRole[] = [
    'Admin',
    'Head P&M',
    'Project Manager',
    'P&M Manager',
    'Maintenance Engineer',
    'Store Officer',
    'Operator',
    'Viewer',
  ];

  const renderSelectors = (compactGrid = false) => (
    <>
      {/* Project Selector */}
      <div
        className={`relative flex items-center rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-200 ${
          compactGrid ? 'w-full' : ''
        }`}
      >
        <Layers className="mr-2 h-3.5 w-3.5 text-amber-400 shrink-0" />
        <select
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          className={`bg-transparent pr-2 font-medium text-slate-200 focus:outline-none cursor-pointer truncate ${
            compactGrid ? 'w-full min-w-0' : 'max-w-[165px]'
          }`}
          title="Select Infrastructure Project"
        >
          <option value="ALL" className="bg-slate-900 text-slate-200">
            All Projects (Fleet View)
          </option>
          {PROJECTS.map((proj) => (
            <option key={proj} value={proj} className="bg-slate-900 text-slate-200">
              {proj}
            </option>
          ))}
        </select>
      </div>

      {/* Site Selector */}
      <div
        className={`relative flex items-center rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-200 ${
          compactGrid ? 'w-full' : ''
        }`}
      >
        <MapPin className="mr-2 h-3.5 w-3.5 text-emerald-400 shrink-0" />
        <select
          value={selectedSite}
          onChange={(e) => setSelectedSite(e.target.value)}
          className={`bg-transparent pr-2 font-medium text-slate-200 focus:outline-none cursor-pointer truncate ${
            compactGrid ? 'w-full min-w-0' : 'max-w-[155px]'
          }`}
          title="Select Work Package / Site"
        >
          <option value="ALL" className="bg-slate-900 text-slate-200">
            All Sites / Packages
          </option>
          {SITES.map((site) => (
            <option key={site} value={site} className="bg-slate-900 text-slate-200">
              {site}
            </option>
          ))}
        </select>
      </div>

      {/* Equipment Selector */}
      <div
        className={`relative flex items-center rounded-lg bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-slate-200 ${
          compactGrid ? 'w-full' : ''
        }`}
      >
        <Truck className="mr-2 h-3.5 w-3.5 text-cyan-400 shrink-0" />
        <select
          value={selectedEquipmentId}
          onChange={(e) => setSelectedEquipmentId(e.target.value)}
          className={`bg-transparent pr-2 font-medium text-slate-200 focus:outline-none cursor-pointer truncate ${
            compactGrid ? 'w-full min-w-0' : 'max-w-[160px]'
          }`}
          title="Quick Select Machine"
        >
          <option value="ALL" className="bg-slate-900 text-slate-200">
            All Equipment ({equipmentList.length} Units)
          </option>
          {equipmentList.map((eq) => (
            <option key={eq.id} value={eq.id} className="bg-slate-900 text-slate-200">
              {eq.id} – {eq.model}
            </option>
          ))}
        </select>
      </div>
    </>
  );

  return (
    <header className="sticky top-0 z-30 w-full border-b border-slate-800 bg-slate-950/95 backdrop-blur-md">
      {/* Click-outside backdrop for open dropdowns */}
      {(showNotifications || showRoleMenu) && (
        <div
          className="fixed inset-0 z-30"
          onClick={() => {
            setShowNotifications(false);
            setShowRoleMenu(false);
          }}
          aria-hidden="true"
        />
      )}

      {/* Primary Top Bar Row */}
      <div className="flex h-14 sm:h-16 w-full items-center justify-between gap-2 px-2.5 sm:px-4">
        {/* Left: Hamburger (mobile/tablet) + Brand */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              setShowNotifications(false);
              setShowRoleMenu(false);
              onOpenMobileMenu();
            }}
            className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2 sm:gap-2.5 text-left transition-opacity hover:opacity-90 min-w-0 cursor-pointer"
          >
            <div className="relative flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 shadow-lg shadow-amber-500/20">
              <Wrench className="h-4 w-4 sm:h-5 sm:w-5 text-slate-950 stroke-[2.5]" />
              <span className="absolute -bottom-1 -right-1 flex h-3.5 w-3.5 sm:h-4 sm:w-4 items-center justify-center rounded-full bg-slate-950 text-[8px] sm:text-[9px] font-black text-amber-400 border border-amber-500/60">
                P
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="hidden sm:inline text-sm md:text-base font-black tracking-wider text-white whitespace-nowrap truncate">
                  PLANT AND <span className="text-amber-400">MACHINERY</span>
                </span>
                <span className="sm:hidden text-xs font-black tracking-wider text-white whitespace-nowrap">
                  PLANT<span className="text-amber-400">MITRA</span>
                </span>
                <span className="hidden lg:inline-block rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-400 border border-amber-500/20 whitespace-nowrap">
                  P&amp;M Desk
                </span>
              </div>
              <p className="hidden md:block text-[10px] font-medium text-slate-400 truncate">
                Indian Infrastructure Digital Technical Control Tower
              </p>
            </div>
          </button>

          {/* Demo Data Tag (large desktop) */}
          <div className="hidden 2xl:flex items-center space-x-1.5 rounded-full bg-blue-950/60 px-2.5 py-1 text-[10px] font-semibold text-blue-300 border border-blue-800/50 whitespace-nowrap shrink-0">
            <Database className="h-3 w-3 text-blue-400" />
            <span>DEMO DATA</span>
          </div>
        </div>

        {/* Center: Global Selectors (inline on 2xl+ desktop) */}
        <div className="hidden 2xl:flex items-center gap-2 text-xs shrink-0">
          {renderSelectors(false)}
        </div>

        {/* Right: Action Buttons & Utilities */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Filter Toggle (< 2xl: laptop, tablet, mobile) */}
          <button
            type="button"
            onClick={() => {
              setShowFilters((prev) => !prev);
              setShowNotifications(false);
              setShowRoleMenu(false);
            }}
            className={`relative flex 2xl:hidden h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
              showFilters || hasActiveFilter
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white'
            }`}
            title="Filter by Project, Site & Equipment"
            aria-expanded={showFilters}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden xl:inline">Filters</span>
            {hasActiveFilter && (
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
            )}
          </button>

          {/* Global Search Button */}
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 border border-slate-800 px-2.5 text-xs text-slate-400 hover:border-slate-700 hover:text-slate-200 transition-colors cursor-pointer"
            title="Search across Equipment, Breakdowns, Parts, RCAs (Press /)"
          >
            <Search className="h-3.5 w-3.5 text-slate-300 shrink-0" />
            <span className="hidden xl:inline whitespace-nowrap">Search...</span>
            <kbd className="hidden xl:inline-block rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 border border-slate-700">
              /
            </kbd>
          </button>

          {/* AI Quick Diagnostic CTA */}
          <button
            type="button"
            onClick={onOpenAiDiagnostic}
            className="flex h-9 items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 px-2.5 sm:px-3 text-xs font-bold text-slate-950 shadow-md shadow-amber-500/20 hover:from-amber-400 hover:to-amber-500 transition-all cursor-pointer whitespace-nowrap"
            title="AI Diagnostic"
          >
            <Sparkles className="h-3.5 w-3.5 stroke-[2.5] shrink-0" />
            <span className="hidden md:inline">AI Diagnostic</span>
          </button>

          {/* AI Multilingual Voice Agent CTA */}
          <button
            type="button"
            onClick={onOpenVoiceAgent}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 sm:px-3 text-xs font-bold text-emerald-300 shadow-sm hover:bg-emerald-500/20 hover:text-emerald-200 transition-all cursor-pointer whitespace-nowrap"
            title="PlantMitra Gemini Live Voice (English, हिन्दी, বাংলা)"
          >
            <Mic className="h-3.5 w-3.5 text-emerald-400 stroke-[2.5] shrink-0" />
            <span className="hidden md:inline">Live Voice</span>
          </button>

          {/* Notifications Icon & Dropdown */}
          <div className="relative z-40">
            <button
              type="button"
              onClick={() => {
                setShowNotifications((prev) => !prev);
                setShowRoleMenu(false);
              }}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              title="System Alerts & Warnings"
            >
              <Bell className="h-4 w-4" />
              {criticalAlertCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-black text-white shadow-sm">
                  {criticalAlertCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="fixed sm:absolute left-3 sm:left-auto right-3 sm:right-0 top-[3.75rem] sm:top-auto sm:mt-2 w-auto sm:w-80 max-h-[75dvh] overflow-y-auto rounded-xl border border-slate-800 bg-slate-900 p-3 shadow-2xl z-50">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
                  <div className="flex items-center space-x-2">
                    <AlertTriangle className="h-4 w-4 text-amber-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                      Live P&amp;M Alerts ({criticalAlertCount})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-2 text-xs">
                  <div
                    onClick={() => {
                      onNavigate('breakdown');
                      setShowNotifications(false);
                    }}
                    className="rounded-lg bg-red-950/40 border border-red-900/60 p-2 text-red-200 cursor-pointer hover:bg-red-950/70"
                  >
                    <p className="font-semibold text-red-300">3 Critical Breakdowns Active</p>
                    <p className="text-[11px] text-red-400 mt-0.5">
                      EX-01 (Hydraulic drop), HMP-01 (Burner trip), BP-03 (Interlock)
                    </p>
                  </div>

                  <div
                    onClick={() => {
                      onNavigate('pm');
                      setShowNotifications(false);
                    }}
                    className="rounded-lg bg-amber-950/40 border border-amber-900/60 p-2 text-amber-200 cursor-pointer hover:bg-amber-950/70"
                  >
                    <p className="font-semibold text-amber-300">3 Overdue PM Services</p>
                    <p className="text-[11px] text-amber-400 mt-0.5">
                      EX-03 (Cat 320D 500H), DG-01 (500kVA), CR-01 (Monthly)
                    </p>
                  </div>

                  <div
                    onClick={() => {
                      onNavigate('fuel');
                      setShowNotifications(false);
                    }}
                    className="rounded-lg bg-yellow-950/40 border border-yellow-900/60 p-2 text-yellow-200 cursor-pointer hover:bg-yellow-950/70"
                  >
                    <p className="font-semibold text-yellow-300">Fuel Exceptions Detected</p>
                    <p className="text-[11px] text-yellow-400 mt-0.5">
                      Abnormal fuel variance detected – investigation required on EX-01 &amp; HMP-01.
                    </p>
                  </div>

                  <div
                    onClick={() => {
                      onNavigate('spares');
                      setShowNotifications(false);
                    }}
                    className="rounded-lg bg-slate-800 p-2 text-slate-300 cursor-pointer hover:bg-slate-700"
                  >
                    <p className="font-semibold text-slate-200">Critical Spare Shortages</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Duo-Cone Seal (CAT D6R) and Bauer Thermal Valve stock is ZERO.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Role Switcher & User Profile */}
          <div className="relative z-40">
            <button
              type="button"
              onClick={() => {
                setShowRoleMenu((prev) => !prev);
                setShowNotifications(false);
              }}
              className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 border border-slate-800 px-2 sm:px-2.5 text-xs text-slate-200 hover:border-slate-700 transition-colors cursor-pointer"
              title="Switch User Role & Access Level"
            >
              <Shield className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <div className="text-left hidden xl:block">
                <span className="block text-[11px] font-bold text-white leading-tight whitespace-nowrap">
                  {currentRole}
                </span>
                <span className="block text-[9px] text-slate-400 leading-tight whitespace-nowrap">
                  Role Access
                </span>
              </div>
              <ChevronDown className="h-3 w-3 text-slate-400 shrink-0" />
            </button>

            {showRoleMenu && (
              <div className="fixed sm:absolute left-3 sm:left-auto right-3 sm:right-0 top-[3.75rem] sm:top-auto sm:mt-2 w-auto sm:w-56 max-h-[75dvh] overflow-y-auto rounded-xl border border-slate-800 bg-slate-900 p-2 shadow-2xl z-50">
                <div className="px-2 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-800 mb-1">
                  Select Operating Role
                </div>
                <div className="space-y-1">
                  {roles.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setCurrentRole(r);
                        setShowRoleMenu(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 sm:py-1.5 text-xs font-medium text-left transition-colors cursor-pointer ${
                        currentRole === r
                          ? 'bg-amber-500/20 text-amber-400 font-bold'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <span>{r}</span>
                      {currentRole === r && (
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400"></span>
                      )}
                    </button>
                  ))}
                </div>
                <div className="mt-2 pt-2 border-t border-slate-800 text-[10px] text-slate-500 px-2">
                  Simulating enterprise role permissions across P&amp;M hierarchy.
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Global Filter Bar (Mobile, Tablet & Laptop < 2xl) */}
      {showFilters && (
        <div className="2xl:hidden border-t border-slate-800/80 bg-slate-950/95 px-2.5 sm:px-4 py-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            {renderSelectors(true)}
          </div>
          {hasActiveFilter && (
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSelectedProject('ALL');
                  setSelectedSite('ALL');
                  setSelectedEquipmentId('ALL');
                }}
                className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                Reset all filters
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
