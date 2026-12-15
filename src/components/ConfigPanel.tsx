import React, { useState } from 'react';
import {
  MapPin,
  Battery,
  Zap,
  Search,
  Check,
  ChevronDown,
  ChevronUp,
  Map,
  IndianRupee,
  ExternalLink,
  LocateFixed,
  RotateCcw,
} from 'lucide-react';
import { LocationData, PVSystemConfig } from '../types/solar';
import { GeocodingResult, getCurrentUserLocation, searchLocation } from '../lib/weather-api';
import {
  calculatePmSuryaGharSubsidyInr,
  getApplicablePolicies,
  getBundledIndiaTariffDatabase,
  getCurrentIndianFiscalYear,
  IndiaTariffDatabase,
  isTariffDatasetStale,
  matchIndianStateTariff,
} from '../lib/india-tariffs';

interface ConfigPanelProps {
  location: LocationData;
  config: PVSystemConfig;
  tariffDb?: IndiaTariffDatabase;
  onUpdateLocation: (loc: LocationData) => void;
  onUpdateConfig: (newConfig: Partial<PVSystemConfig>) => void;
  onOpenMap: () => void;
  onResetDefaults?: () => void;
}

export const ConfigPanel: React.FC<ConfigPanelProps> = ({
  location,
  config,
  tariffDb = getBundledIndiaTariffDatabase(),
  onUpdateLocation,
  onUpdateConfig,
  onOpenMap,
  onResetDefaults,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [activeAccordion, setActiveAccordion] = useState<'pv' | 'battery' | 'econ' | null>('pv');

  const handleUseCurrentLocation = async () => {
    setIsLocating(true);
    setGeoError(null);
    try {
      const detected = await getCurrentUserLocation();
      onUpdateLocation(detected);
      setSearchResults([]);
    } catch (err: any) {
      setGeoError(err?.message || 'Unable to detect current location.');
    } finally {
      setIsLocating(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    const results = await searchLocation(searchQuery);
    setSearchResults(results);
    setIsSearching(false);
  };

  const selectSearchResult = (item: GeocodingResult) => {
    onUpdateLocation({
      name: item.displayName.split(',').slice(0, 3).join(', '),
      latitude: item.lat,
      longitude: item.lon,
      state: item.state,
      country: item.country,
    });
    setSearchResults([]);
    setSearchQuery('');
  };

  const recommendedTilt = Math.max(10, Math.min(35, Math.round(location.latitude)));
  const activeStateTariff =
    config.tariffMode === 'india-slab'
      ? matchIndianStateTariff(config.stateCode, tariffDb)
      : undefined;
  const datasetStale = isTariffDatasetStale(tariffDb);
  const currentFy = getCurrentIndianFiscalYear();
  const isIndiaLocation =
    Boolean(activeStateTariff) ||
    location.country?.toLowerCase() === 'india' ||
    (!location.country && Boolean(matchIndianStateTariff(location.state || location.name, tariffDb)));
  const isResidentialGridTied =
    isIndiaLocation && !config.isOffGrid && config.loadProfileType !== 'commercial';
  const liveSubsidyInr = calculatePmSuryaGharSubsidyInr(
    config.systemCapacityKw,
    isResidentialGridTied,
    tariffDb
  );
  const applicablePolicies = isIndiaLocation
    ? getApplicablePolicies(tariffDb, activeStateTariff?.stateCode)
    : [];
  const sortedStates = [...tariffDb.states].sort((a, b) =>
    a.stateName.localeCompare(b.stateName)
  );

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
      {/* 1. Location & Interactive Map Pinpoint */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-blue-600" /> Geographic Location
          </label>
          <span className="text-[11px] font-mono text-blue-700 font-semibold">
            {location.latitude.toFixed(2)}°, {location.longitude.toFixed(2)}°
          </span>
        </div>

        {/* Search input with GPS & Map buttons */}
        <form onSubmit={handleSearch} className="relative flex flex-col sm:flex-row gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search city, address..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 focus:border-blue-600 text-xs text-slate-900 pl-8 pr-2 py-2 rounded-xl focus:outline-none transition focus:bg-white"
            />
          </div>
          <div className="grid grid-cols-3 sm:flex gap-1.5 shrink-0">
            <button
              type="submit"
              disabled={isSearching}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 transition text-center"
            >
              {isSearching ? '...' : 'Find'}
            </button>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={isLocating}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 transition flex items-center justify-center gap-1 disabled:opacity-50"
              title="Use Current GPS Location"
            >
              <LocateFixed className={`w-3.5 h-3.5 text-blue-600 ${isLocating ? 'animate-pulse' : ''}`} />
              <span className="sm:hidden xl:inline">{isLocating ? '...' : 'GPS'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenMap}
              className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-2 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1 shadow-sm"
              title="Open Interactive Map to pinpoint exact location"
            >
              <Map className="w-3.5 h-3.5 text-white" />
              <span>Map</span>
            </button>
          </div>
        </form>

        {geoError && (
          <p className="mt-1.5 text-[11px] text-rose-600 font-medium">{geoError}</p>
        )}

        {/* Autocomplete dropdown */}
        {searchResults.length > 0 && (
          <div className="mt-2 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-lg z-20">
            {searchResults.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => selectSearchResult(item)}
                className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-slate-900 border-b border-slate-100 last:border-b-0 transition flex items-center justify-between"
              >
                <span className="truncate pr-2">{item.displayName}</span>
                <Check className="w-3 h-3 text-blue-600 shrink-0" />
              </button>
            ))}
          </div>
        )}

        {/* Active location tag */}
        <div className="mt-2 text-xs text-slate-600 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900 truncate">{location.name}</span>
            <button
              onClick={onOpenMap}
              className="text-[11px] text-blue-600 hover:underline font-semibold shrink-0 ml-2"
            >
              Change
            </button>
          </div>
          {location.accuracyMeters !== undefined && (
            <span className={`text-[10px] font-mono ${location.accuracyMeters > 150 ? 'text-amber-700' : 'text-emerald-700'}`}>
              GPS Accuracy: ±{location.accuracyMeters} m{location.accuracyMeters > 150 ? ' (approximate, refine on Map)' : ''}
            </span>
          )}
        </div>
      </div>

      <div className="h-px bg-slate-100" />

      {/* 2. Solar PV Hardware Parameters */}
      <div>
        <button
          type="button"
          onClick={() => setActiveAccordion(activeAccordion === 'pv' ? null : 'pv')}
          className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2"
        >
          <span className="flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-slate-900" /> Photovoltaic System
          </span>
          {activeAccordion === 'pv' ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {activeAccordion === 'pv' && (
          <div className="flex flex-col gap-3 pt-1">
            {/* System DC Capacity */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 font-medium">System DC Capacity:</span>
                <span className="font-mono font-bold text-slate-900">
                  {config.systemCapacityKw.toFixed(1)} kWp
                </span>
              </div>
              <input
                type="range"
                min="1.0"
                max="100.0"
                step="0.2"
                value={config.systemCapacityKw}
                onChange={(e) =>
                  onUpdateConfig({ systemCapacityKw: parseFloat(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded appearance-none"
              />
            </div>

            {/* Flat Terrace Tilt Angle */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 font-medium">Panel Rack Tilt:</span>
                <span className="font-mono font-bold text-slate-900">
                  {config.panelTiltDeg}° (Optimal: {recommendedTilt}°)
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="50"
                step="1"
                value={config.panelTiltDeg}
                onChange={(e) =>
                  onUpdateConfig({ panelTiltDeg: parseInt(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded appearance-none"
              />
            </div>

            {/* Azimuth Slider */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 font-medium">Panel Azimuth:</span>
                <span className="font-mono font-bold text-slate-900">
                  {config.panelAzimuthDeg}° ({config.panelAzimuthDeg === 180 ? 'True South' : `${config.panelAzimuthDeg}°`})
                </span>
              </div>
              <input
                type="range"
                min="90"
                max="270"
                step="5"
                value={config.panelAzimuthDeg}
                onChange={(e) =>
                  onUpdateConfig({ panelAzimuthDeg: parseInt(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded appearance-none"
              />
            </div>

            {/* Inverter Capacity & Losses */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                  Inverter AC (kW):
                </label>
                <input
                  type="number"
                  min="0.5"
                  max="120"
                  step="0.5"
                  value={config.inverterCapacityKw}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onUpdateConfig({ inverterCapacityKw: Number.isNaN(val) ? 1 : val });
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900 font-mono focus:bg-white"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                  System Losses (%):
                </label>
                <input
                  type="number"
                  min="5"
                  max="30"
                  step="1"
                  value={config.systemLossesPercent}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onUpdateConfig({ systemLossesPercent: Number.isNaN(val) ? 14 : val });
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900 font-mono focus:bg-white"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="h-px bg-slate-100" />

      {/* 3. Battery Storage System (BESS) */}
      <div>
        <button
          type="button"
          onClick={() => setActiveAccordion(activeAccordion === 'battery' ? null : 'battery')}
          className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2"
        >
          <span className="flex items-center gap-1.5">
            <Battery className="w-3.5 h-3.5 text-slate-900" /> Battery Storage (Optional)
          </span>
          {activeAccordion === 'battery' ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {activeAccordion === 'battery' && (
          <div className="flex flex-col gap-3 pt-1">
            <label className="flex items-center gap-2 cursor-pointer bg-slate-50 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100/60 transition">
              <input
                type="checkbox"
                checked={config.hasBattery}
                onChange={(e) => onUpdateConfig({ hasBattery: e.target.checked })}
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span className="text-xs text-slate-800 font-medium">
                Include Battery Storage Bank
              </span>
            </label>

            {config.hasBattery && (
              <>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 font-medium">Battery Capacity:</span>
                    <span className="font-mono font-bold text-slate-900">
                      {config.batteryCapacityKwh.toFixed(1)} kWh
                    </span>
                  </div>
                  <input
                    type="range"
                    min="2.0"
                    max="100.0"
                    step="0.5"
                    value={config.batteryCapacityKwh}
                    onChange={(e) =>
                      onUpdateConfig({ batteryCapacityKwh: parseFloat(e.target.value) })
                    }
                    className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded appearance-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                      Max Output (kW):
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="30"
                      step="0.5"
                      value={config.batteryMaxPowerKw}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        onUpdateConfig({ batteryMaxPowerKw: Number.isNaN(val) ? 3 : val });
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900 font-mono focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                      Min Reserve (%):
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="30"
                      step="1"
                      value={config.batteryMinSocPercent}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        onUpdateConfig({ batteryMinSocPercent: Number.isNaN(val) ? 15 : val });
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900 font-mono focus:bg-white"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="h-px bg-slate-100" />

      {/* 4. Tariffs & System Cost */}
      <div>
        <button
          type="button"
          onClick={() => setActiveAccordion(activeAccordion === 'econ' ? null : 'econ')}
          className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2"
        >
          <span className="flex items-center gap-1.5">
            <IndianRupee className="w-3.5 h-3.5 text-slate-900" /> Tariffs & Economics
          </span>
          {activeAccordion === 'econ' ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {activeAccordion === 'econ' && (
          <div className="flex flex-col gap-3 pt-1">
            {/* Daily Consumption */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 font-medium">Daily Demand:</span>
                <span className="font-mono font-bold text-slate-900">
                  {config.dailyConsumptionKwh} kWh / day
                </span>
              </div>
              <input
                type="range"
                min="3"
                max="400"
                step="1"
                value={config.dailyConsumptionKwh}
                onChange={(e) =>
                  onUpdateConfig({ dailyConsumptionKwh: parseFloat(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded appearance-none"
              />
              <span className="text-[10px] text-slate-400 block mt-0.5">
                ~{Math.round(config.dailyConsumptionKwh * 30)} units / month
              </span>
            </div>

            {/* Load Profile Type */}
            <div>
              <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                Usage Pattern:
              </label>
              <select
                value={config.loadProfileType}
                onChange={(e) => {
                  const nextProfile = e.target.value as PVSystemConfig['loadProfileType'];
                  const patch: Partial<PVSystemConfig> = { loadProfileType: nextProfile };
                  if (activeStateTariff) {
                    patch.gridElectricityRateInr =
                      nextProfile === 'commercial'
                        ? activeStateTariff.commercialRateInr
                        : (activeStateTariff.domesticSlabs[
                            activeStateTariff.domesticSlabs.length - 1
                          ]?.rateInr ?? config.gridElectricityRateInr);
                  }
                  onUpdateConfig(patch);
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              >
                <option value="residential">Residential (Morning & Evening Peak)</option>
                <option value="evening-heavy">Evening-Heavy (AC / Night load)</option>
                <option value="commercial">Commercial (Daytime 9am - 6pm)</option>
                <option value="flat">Flat / Constant Industrial Base</option>
              </select>
            </div>

            {/* Off-Grid Mode Toggle */}
            <label className="flex items-center gap-2 cursor-pointer bg-slate-50 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100/60 transition">
              <input
                type="checkbox"
                checked={Boolean(config.isOffGrid)}
                onChange={(e) => onUpdateConfig({ isOffGrid: e.target.checked })}
                className="w-4 h-4 accent-blue-600 rounded"
              />
              <span className="text-xs text-slate-800 font-medium">
                Off-Grid Standalone System (No Grid)
              </span>
            </label>

            {/* Editable Avoided Diesel Rate for Off-Grid */}
            {config.isOffGrid && (
              <div>
                <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                  Avoided Diesel Cost (₹/unit):
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={config.offGridDieselRateInr ?? 22}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onUpdateConfig({ offGridDieselRateInr: Number.isNaN(val) ? 0 : val });
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900 font-mono focus:bg-white"
                />
              </div>
            )}

            {/* State/UT Tariff Selector */}
            <div>
              <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                State / UT Tariff Schedule:
              </label>
              <select
                value={activeStateTariff ? activeStateTariff.stateCode : ''}
                onChange={(e) => {
                  const code = e.target.value;
                  if (!code) {
                    onUpdateConfig({ tariffMode: 'flat', stateCode: undefined });
                    return;
                  }
                  const selected = tariffDb.states.find((s) => s.stateCode === code);
                  if (!selected) return;
                  onUpdateConfig({
                    tariffMode: 'india-slab',
                    stateCode: selected.stateCode,
                    feedInTariffInr: selected.exportCreditInr,
                    gridElectricityRateInr:
                      config.loadProfileType === 'commercial'
                        ? selected.commercialRateInr
                        : (selected.domesticSlabs[selected.domesticSlabs.length - 1]?.rateInr ??
                            config.gridElectricityRateInr),
                  });
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900"
              >
                <option value="">Custom Flat Rate</option>
                {sortedStates.map((s) => (
                  <option key={s.stateCode} value={s.stateCode}>
                    {s.stateName} ({s.regulator})
                  </option>
                ))}
              </select>

              {activeStateTariff && (
                <div className="mt-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex flex-col gap-1.5 text-[11px]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="font-semibold text-slate-800 leading-tight">
                        {activeStateTariff.discom}
                      </span>
                      <span className="bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold">
                        {activeStateTariff.regulator}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold border ${
                          datasetStale
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {datasetStale
                          ? `FY ${tariffDb.metadata.financialYear} (Check ${currentFy})`
                          : `FY ${tariffDb.metadata.financialYear}`}
                      </span>
                    </div>
                    <a
                      href={activeStateTariff.sercUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 hover:underline font-semibold inline-flex items-center gap-1 shrink-0 text-[10px]"
                    >
                      <span>SERC</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {config.loadProfileType === 'commercial' ? (
                    <div className="text-[10px] text-slate-600 font-mono">
                      Commercial: ₹{activeStateTariff.commercialRateInr.toFixed(2)}/u, Export: ₹{activeStateTariff.exportCreditInr.toFixed(2)}/u
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {(() => {
                        let prev = 0;
                        return activeStateTariff.domesticSlabs.map((slab, idx) => {
                          const label =
                            slab.upToUnits === null
                              ? prev === 0
                                ? 'All'
                                : `>${prev}u`
                              : `${prev === 0 ? 0 : prev + 1}-${slab.upToUnits}u`;
                          if (slab.upToUnits !== null) prev = slab.upToUnits;
                          return (
                            <span
                              key={idx}
                              className="bg-white border border-slate-200 rounded px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                            >
                              {label}: ₹{slab.rateInr.toFixed(2)}
                            </span>
                          );
                        });
                      })()}
                      {(activeStateTariff.fixedChargePerKwMonthInr > 0 ||
                        activeStateTariff.dutyPercent > 0) && (
                        <span className="text-[10px] text-slate-500 w-full mt-0.5">
                          Fixed: ₹{activeStateTariff.fixedChargePerKwMonthInr}/kW/mo, Duty: {activeStateTariff.dutyPercent}%
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* PM Surya Ghar Subsidy Checkbox (Residential Grid-Tied) */}
            {isResidentialGridTied && (
              <label className="flex items-start gap-2 cursor-pointer bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200 hover:bg-emerald-50 transition">
                <input
                  type="checkbox"
                  checked={Boolean(config.applyPmSuryaGharSubsidy)}
                  onChange={(e) =>
                    onUpdateConfig({ applyPmSuryaGharSubsidy: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-600 rounded mt-0.5"
                />
                <div className="flex flex-col text-xs">
                  <span className="text-slate-800 font-medium">
                    Apply PM Surya Ghar Subsidy (up to ₹{(tariffDb.metadata.subsidyConfig?.maxSubsidyInr ?? 78000).toLocaleString('en-IN')})
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-emerald-700">
                    CFA for {config.systemCapacityKw.toFixed(1)} kWp: ₹
                    {liveSubsidyInr.toLocaleString('en-IN')}
                  </span>
                </div>
              </label>
            )}

            {/* Tracked Central & State Solar Policies */}
            {applicablePolicies.length > 0 && (
              <details className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-[11px]">
                <summary className="cursor-pointer font-semibold text-slate-700 flex items-center justify-between list-none">
                  <span>Active Solar Policies &amp; Rules ({applicablePolicies.length})</span>
                  <span className="text-[10px] font-mono text-slate-500">
                    Verified {tariffDb.metadata.lastVerified}
                  </span>
                </summary>
                <div className="mt-2 flex flex-col gap-2 max-h-56 overflow-y-auto pr-1">
                  {applicablePolicies.map((policy) => (
                    <div
                      key={policy.id}
                      className="bg-white border border-slate-200 rounded-lg p-2 flex flex-col gap-1"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <span className="font-semibold text-slate-800 leading-snug">
                          {policy.name}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-semibold shrink-0 border ${
                            policy.status === 'Updated'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : policy.status === 'Upcoming'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {policy.status}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-600 leading-relaxed">
                        {policy.summary}
                      </p>
                      <div className="flex items-center justify-between text-[9px] text-slate-500 font-mono">
                        <span>
                          {policy.authority} · {policy.scope} · FY {policy.effectiveFy}
                        </span>
                        <a
                          href={policy.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-blue-600 hover:underline inline-flex items-center gap-0.5"
                        >
                          <span>Source</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </details>
            )}

            {/* Tariffs */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                  Grid Tariff (₹/unit):
                </label>
                <input
                  type="number"
                  min="0.0"
                  max="25.0"
                  step="0.1"
                  value={config.gridElectricityRateInr}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    const nextRate = Number.isNaN(val) ? 7.5 : val;
                    const patch: Partial<PVSystemConfig> = {
                      gridElectricityRateInr: nextRate,
                    };
                    if (
                      activeStateTariff &&
                      !config.isOffGrid &&
                      config.loadProfileType !== 'commercial'
                    ) {
                      patch.tariffMode = 'flat';
                      patch.stateCode = undefined;
                    }
                    onUpdateConfig(patch);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900 font-mono focus:bg-white"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-500 block mb-1 font-medium">
                  Export Credit (₹/unit):
                </label>
                <input
                  type="number"
                  min="0.0"
                  max="15.0"
                  step="0.1"
                  value={config.feedInTariffInr}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    onUpdateConfig({
                      feedInTariffInr: Number.isNaN(val) ? 0 : val,
                    });
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900 font-mono focus:bg-white"
                />
              </div>
            </div>

            {/* System Cost */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-[11px] text-slate-500 font-medium">
                  Turnkey System Cost (₹):
                </label>
                <span className="text-[11px] font-mono text-slate-900 font-bold">
                  ₹{(config.systemCostInr / 100000).toFixed(2)} Lakh
                </span>
              </div>
              <input
                type="number"
                min="0"
                max="50000000"
                step="5000"
                value={config.systemCostInr}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onUpdateConfig({ systemCostInr: Number.isNaN(val) ? 0 : val });
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-slate-900 font-mono focus:bg-white"
              />
            </div>
          </div>
        )}
      </div>

      {onResetDefaults && (
        <button
          type="button"
          onClick={onResetDefaults}
          className="mt-1 w-full flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 py-2 rounded-xl transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset to Chennai Default</span>
        </button>
      )}
    </div>
  );
};
