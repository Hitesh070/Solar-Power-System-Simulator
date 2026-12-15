import { useState, useEffect, useCallback, useRef } from 'react';
import {
  LayoutDashboard,
  Box,
  Clock,
  BarChart3,
  IndianRupee,
  Cpu,
  Github,
  Sun,
  AlertCircle,
  MapPin,
  Zap,
} from 'lucide-react';
import { LocationData, PVSystemConfig, CompleteSimulationResults } from './types/solar';
import { PRESETS, SystemPreset } from './lib/mock-presets';
import { runSolarSimulation } from './lib/simulator';
import {
  getBundledIndiaTariffDatabase,
  IndiaTariffDatabase,
  loadIndiaTariffDatabase,
  matchIndianStateTariff,
} from './lib/india-tariffs';
import { Navbar } from './components/Navbar';
import { ConfigPanel } from './components/ConfigPanel';
import { OverviewTab } from './components/OverviewTab';
import { HourlySimulationTab } from './components/HourlySimulationTab';
import { MonthlyYieldTab } from './components/MonthlyYieldTab';
import { ThreeSolarScene } from './components/ThreeSolarScene';
import { FinancialsTab } from './components/FinancialsTab';
import { SystemSpecsTab } from './components/SystemSpecsTab';
import { EducationModal } from './components/EducationModal';
import { MapPickerModal } from './components/MapPickerModal';

type ActiveTab = 'overview' | '3d' | 'hourly' | 'monthly' | 'financials' | 'specs';

export function App() {
  const defaultPreset = PRESETS[0];

  const [location, setLocation] = useState<LocationData>(defaultPreset.location);
  const [config, setConfig] = useState<PVSystemConfig>(defaultPreset.config);
  const [tariffDb, setTariffDb] = useState<IndiaTariffDatabase>(getBundledIndiaTariffDatabase);
  const [results, setResults] = useState<CompleteSimulationResults | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isEducationOpen, setIsEducationOpen] = useState<boolean>(false);
  const [isMapOpen, setIsMapOpen] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const requestIdRef = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    loadIndiaTariffDatabase().then((db) => {
      if (!cancelled) {
        setTariffDb(db);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const executeSimulation = useCallback(
    async (
      loc: LocationData,
      cfg: PVSystemConfig,
      db: IndiaTariffDatabase,
      forceRefresh: boolean = false
    ) => {
      const currentReqId = ++requestIdRef.current;
      setIsLoading(true);
      setErrorMsg(null);
      try {
        const simResults = await runSolarSimulation(loc, cfg, undefined, true, forceRefresh, db);
        if (currentReqId === requestIdRef.current) {
          setResults(simResults);
        }
      } catch (err: any) {
        console.error('Simulation error:', err);
        if (currentReqId === requestIdRef.current) {
          setErrorMsg('Failed to run simulation. Please verify input parameters.');
        }
      } finally {
        if (currentReqId === requestIdRef.current) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    executeSimulation(location, config, tariffDb);
  }, [executeSimulation, location, config, tariffDb]);

  const handleSelectPreset = (preset: SystemPreset) => {
    setLocation(preset.location);
    setConfig(preset.config);
  };

  const handleUpdateConfig = (newConfigPart: Partial<PVSystemConfig>) => {
    setConfig((prev) => ({ ...prev, ...newConfigPart }));
  };

  const handleUpdateLocation = (newLoc: LocationData) => {
    setLocation(newLoc);

    const countryNorm = newLoc.country?.trim().toLowerCase();
    const isExplicitlyNonIndia = Boolean(
      countryNorm && countryNorm !== 'india' && countryNorm !== 'in'
    );
    const isIndiaLocation =
      countryNorm === 'india' || countryNorm === 'in' || /\bindia\b/i.test(newLoc.name);

    let matched = !isExplicitlyNonIndia
      ? matchIndianStateTariff(newLoc.state, tariffDb)
      : undefined;

    if (!matched && !isExplicitlyNonIndia && newLoc.name) {
      for (const part of newLoc.name.split(',')) {
        const candidate = matchIndianStateTariff(part, tariffDb);
        if (candidate) {
          matched = candidate;
          break;
        }
      }
    }

    if (matched) {
      const targetState = matched;
      setConfig((prev) => ({
        ...prev,
        tariffMode: 'india-slab',
        stateCode: targetState.stateCode,
        feedInTariffInr: targetState.exportCreditInr,
        gridElectricityRateInr:
          prev.loadProfileType === 'commercial'
            ? targetState.commercialRateInr
            : (targetState.domesticSlabs[targetState.domesticSlabs.length - 1]?.rateInr ??
                prev.gridElectricityRateInr),
      }));
    } else if (isIndiaLocation) {
      setConfig((prev) => ({
        ...prev,
        tariffMode: 'india-slab',
      }));
    } else if (isExplicitlyNonIndia) {
      setConfig((prev) => ({
        ...prev,
        tariffMode: 'flat',
        stateCode: undefined,
        applyPmSuryaGharSubsidy: false,
      }));
    }
  };

  const handleRefresh = () => {
    executeSimulation(location, config, tariffDb, true);
  };

  const handleResetDefaults = () => {
    setLocation(defaultPreset.location);
    setConfig(defaultPreset.config);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-slate-900 selection:text-white">
      {/* Top Navigation Bar */}
      <Navbar
        onSelectPreset={handleSelectPreset}
        onOpenEducation={() => setIsEducationOpen(true)}
        onOpenMap={() => setIsMapOpen(true)}
        simulationResults={results}
        isLoading={isLoading}
        onRefresh={handleRefresh}
      />

      {/* Main Workspace Layout */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-4 lg:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Left Column: Configuration & Hardware Parameters */}
        <aside className="lg:col-span-4 xl:col-span-3 flex flex-col gap-4 min-w-0">
          {/* Mobile Preset Selector (Navbar hides preset dropdown below md) */}
          <div className="md:hidden bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">
              Quick Benchmark Preset
            </label>
            <select
              onChange={(e) => {
                const selected = PRESETS.find((p) => p.id === e.target.value);
                if (selected) handleSelectPreset(selected);
              }}
              defaultValue=""
              className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-700 rounded-xl px-3 py-2 font-medium focus:outline-none focus:border-blue-600"
            >
              <option value="" disabled>
                Load Benchmark Preset...
              </option>
              {PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name} ({preset.badge})
                </option>
              ))}
            </select>
          </div>
          <ConfigPanel
            location={location}
            config={config}
            tariffDb={tariffDb}
            onUpdateLocation={handleUpdateLocation}
            onUpdateConfig={handleUpdateConfig}
            onOpenMap={() => setIsMapOpen(true)}
            onResetDefaults={handleResetDefaults}
          />
        </aside>

        {/* Right Column: Dashboards & Visualizations */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4 min-w-0">
          {/* Tab Navigation Segmented Bar */}
          <div className="bg-white border border-slate-200 p-1 rounded-xl flex items-center gap-1 overflow-x-auto shadow-sm">
            <button
              onClick={() => setActiveTab('overview')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'overview'
                  ? 'bg-slate-900 text-white font-bold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>

            <button
              onClick={() => setActiveTab('3d')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                activeTab === '3d'
                  ? 'bg-slate-900 text-white font-bold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>Flat Terrace 3D</span>
            </button>

            <button
              onClick={() => setActiveTab('hourly')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'hourly'
                  ? 'bg-slate-900 text-white font-bold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Diurnal 24h</span>
            </button>

            <button
              onClick={() => setActiveTab('monthly')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'monthly'
                  ? 'bg-slate-900 text-white font-bold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Monthly Yield</span>
            </button>

            <button
              onClick={() => setActiveTab('financials')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'financials'
                  ? 'bg-slate-900 text-white font-bold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <IndianRupee className="w-3.5 h-3.5" />
              <span>Financials (ROI)</span>
            </button>

            <button
              onClick={() => setActiveTab('specs')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                activeTab === 'specs'
                  ? 'bg-slate-900 text-white font-bold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>BOM Schedule</span>
            </button>
          </div>

          {/* Error Message if any */}
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3.5 rounded-xl flex items-center gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Active Tab View */}
          {results ? (
            <div className="transition-all duration-200">
              {activeTab === 'overview' && <OverviewTab results={results} />}

              {activeTab === '3d' && (
                <div className="flex flex-col gap-3">
                  <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-sm">
                    <span className="flex items-center gap-1.5 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      Flat Concrete Terrace Rooftop Simulation for {location.name}
                    </span>
                    <span className="font-mono text-slate-800 font-bold text-[11px] bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                      Tilt: {config.panelTiltDeg}° | Facing: True South ({config.panelAzimuthDeg}°)
                    </span>
                  </div>
                  <ThreeSolarScene
                    latitude={location.latitude}
                    longitude={location.longitude}
                    panelTiltDeg={config.panelTiltDeg}
                    panelAzimuthDeg={config.panelAzimuthDeg}
                    systemCapacityKw={config.systemCapacityKw}
                  />
                </div>
              )}

              {activeTab === 'hourly' && <HourlySimulationTab results={results} />}

              {activeTab === 'monthly' && <MonthlyYieldTab results={results} />}

              {activeTab === 'financials' && <FinancialsTab results={results} />}

              {activeTab === 'specs' && <SystemSpecsTab results={results} />}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-16 flex flex-col items-center justify-center text-center shadow-sm">
              <Sun className="w-10 h-10 text-amber-500 animate-spin mb-3" />
              <h3 className="text-sm font-bold text-slate-900">Running Solar Physics Model...</h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                Computing astronomical solar positions, Hay-Davies plane of array transposition, and financial calculations.
              </p>
            </div>
          )}
        </div>
      </main>

      {/* Physics Theory Modal */}
      <EducationModal
        isOpen={isEducationOpen}
        onClose={() => setIsEducationOpen(false)}
      />

      {/* Interactive Map Picker Modal */}
      <MapPickerModal
        isOpen={isMapOpen}
        initialLocation={location}
        onClose={() => setIsMapOpen(false)}
        onSelectLocation={handleUpdateLocation}
      />

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500 flex flex-col gap-2">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sun className="w-3.5 h-3.5 text-amber-500" />
            <span className="flex items-center gap-1 font-semibold text-slate-800">
              <span>Solar Grid</span>
              <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
            </span>
            <span>•</span>
            <span>Solar Power System Simulator</span>
            <span>•</span>
            <span>Open-Meteo & NREL Reference Models</span>
          </div>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/Hitesh070/Solar-Power-System-Simulator"
              target="_blank"
              rel="noreferrer"
              className="text-slate-600 hover:text-slate-900 transition flex items-center gap-1.5 font-medium"
            >
              <Github className="w-4 h-4" />
              <span>GitHub Repository</span>
            </a>
          </div>
        </div>
        <p className="text-[11px] text-slate-400 text-center sm:text-left">
          Disclaimer: All energy yields, utility savings, BOM equipment prices, subsidies, and ROI figures are informational estimates only, not actual vendor quotes, binding DISCOM bills, or professional advice. Verify all specs and local tariff orders before purchasing.
        </p>
      </footer>
    </div>
  );
}

export default App;
