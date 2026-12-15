import fs from 'fs';
import path from 'path';
import { calculateSolarAngles, calculatePlaneOfArrayIrradiance, calculateCellTemperature, calculatePowerOutput } from '../lib/solar-engine';
import { dispatchHourlyEnergy } from '../lib/battery-engine';
import { computeSimulationMetrics } from '../lib/financial-engine';
import { generateSyntheticYearlyWeather } from '../lib/weather-api';
import { runSolarSimulation } from '../lib/simulator';
import {
  getBundledIndiaTariffDatabase,
  getCurrentIndianFiscalYear,
  isTariffDatasetStale,
  calculateMonthlyDomesticSlabBill,
  calculatePmSuryaGharSubsidyInr,
  matchIndianStateTariff,
} from '../lib/india-tariffs';
import { PVSystemConfig, HourlyWeatherRecord } from '../types/solar';

console.log('--- STARTING RIGOROUS SOLAR PHYSICS ENGINE VERIFICATION ---');

let testsFailed = 0;

function assert(condition: boolean, passMsg: string, failMsg: string) {
  if (condition) {
    console.log(`✅ ${passMsg}`);
  } else {
    console.error(`❌ ${failMsg}`);
    testsFailed++;
  }
}

// Test 1: NREL SPA Golden Reference Benchmark
// Location: Golden, Colorado (39.742476°N, -105.1786°W)
// Timestamp: 2003-10-17 12:30:30 MST (-07:00) -> 2003-10-17 19:30:30 UTC
// Reference values from NREL SPA / Reda & Andreas: Zenith = 50.1116°, Azimuth = 194.340°
const spaGoldenDate = new Date('2003-10-17T19:30:30Z');
const spaAngles = calculateSolarAngles(39.742476, -105.1786, spaGoldenDate);
console.log(`[TEST 1 - SPA Golden] Zenith: ${spaAngles.zenithDeg.toFixed(3)}° (Ref: 50.112°), Azimuth: ${spaAngles.azimuthDeg.toFixed(3)}° (Ref: 194.340°)`);
const zenithDiff = Math.abs(spaAngles.zenithDeg - 50.1116);
const azimuthDiff = Math.abs(spaAngles.azimuthDeg - 194.340);
assert(
  zenithDiff < 0.4 && azimuthDiff < 0.5,
  'TEST 1 PASSED: Solar position matches NREL SPA Golden Benchmark within ±0.4°',
  `TEST 1 FAILED: Zenith diff ${zenithDiff.toFixed(3)}°, Azimuth diff ${azimuthDiff.toFixed(3)}°`
);

// Test 2: Bengaluru Solar Noon at Solstice
const solsticeDate = new Date('2026-06-21T06:50:00Z');
const blrAngles = calculateSolarAngles(12.9716, 77.5946, solsticeDate);
console.log(`[TEST 2 - Bengaluru Solstice] Zenith: ${blrAngles.zenithDeg.toFixed(2)}°, Elevation: ${blrAngles.elevationDeg.toFixed(2)}°`);
assert(
  blrAngles.elevationDeg > 78 && blrAngles.elevationDeg < 82,
  'TEST 2 PASSED: Tropical high elevation solar angle verified',
  'TEST 2 FAILED: Bengaluru solar elevation out of expected range'
);

// Test 3: Hay-Davies POA Transposition & ASHRAE IAM Glass Reflection
const dummyWeather: HourlyWeatherRecord = {
  datetime: '2026-06-21T06:50:00Z',
  hour: 12,
  month: 6,
  ghi: 960,
  dni: 890,
  dhi: 130,
  tempAmbientC: 32,
  windSpeedMs: 2.5,
};

const poa = calculatePlaneOfArrayIrradiance(dummyWeather, blrAngles, 14, 180);
console.log(`[TEST 3 - POA & IAM] POA Total: ${poa.poaTotal.toFixed(1)} W/m², IAM: ${poa.iam.toFixed(3)}`);
assert(
  poa.poaTotal > 850 && poa.poaTotal < 1100 && poa.iam > 0.95,
  'TEST 3 PASSED: Hay-Davies transposition with physical IAM transmission verified',
  'TEST 3 FAILED: POA transposition or IAM out of expected bounds'
);

// Test 4: Faiman Cell Temperature Model (IEC 61853 standard)
// At 800 W/m², 20°C ambient, and standard NOCT 1 m/s rack-level wind speed (approx 1.3 m/s at 10m mast):
const noctCheck = calculateCellTemperature(800, 20, 1.316);
console.log(`[TEST 4 - Faiman Model] NOCT Calibration Temp: ${noctCheck.toFixed(2)}°C (Ref: 45.0°C)`);
assert(
  Math.abs(noctCheck - 45.0) < 0.3,
  'TEST 4 PASSED: Faiman model precisely calibrates to 45.0°C NOCT',
  `TEST 4 FAILED: NOCT calibration discrepancy: ${noctCheck}°C`
);

// Test 5: Power Output & Inverter Model
const testConfig: PVSystemConfig = {
  systemCapacityKw: 3.3,
  panelTiltDeg: 14,
  panelAzimuthDeg: 180,
  panelEfficiencyPercent: 21.2,
  tempCoefficientPmax: -0.35,
  systemLossesPercent: 14,
  inverterCapacityKw: 3.0,
  inverterEfficiencyPercent: 97.5,
  hasBattery: false,
  batteryCapacityKwh: 0,
  batteryMaxPowerKw: 0,
  batteryRoundTripEfficiency: 0.90,
  batteryMinSocPercent: 15,
  dailyConsumptionKwh: 14,
  loadProfileType: 'residential',
  gridElectricityRateInr: 7.50,
  feedInTariffInr: 3.20,
  systemCostInr: 175000,
  annualDegradationPercent: 0.5,
};

const cellTemp = calculateCellTemperature(poa.poaTotal, 32, 2.5);
const power = calculatePowerOutput(poa.poaTotal, cellTemp, testConfig);
console.log(`[TEST 5 - Power Output] DC Power: ${power.dcPowerKw} kW, AC Power: ${power.acPowerKw} kW`);
assert(
  power.dcPowerKw > 2.0 && power.acPowerKw <= 3.0,
  'TEST 5 PASSED: DC power and inverter AC clipping verified',
  'TEST 5 FAILED: Power output out of expected bounds'
);

// Test 6: Physical Energy Conservation in Battery Dispatch
const batteryState = { currentSocKwh: 0 };
const dispatch = dispatchHourlyEnergy(power.acPowerKw, 0.8, batteryState, testConfig);
const energyTotal = dispatch.directSolarUsedKw + dispatch.batteryChargeKw + dispatch.gridExportKw;
const diff = Math.abs(energyTotal - power.acPowerKw);
console.log(`[TEST 6 - Energy Conservation] AC: ${power.acPowerKw} kW, Sum of Outflows: ${energyTotal} kW, diff: ${diff.toFixed(4)}`);
assert(
  diff < 0.001,
  'TEST 6 PASSED: Strict 1st Law of Thermodynamics Energy Conservation verified',
  `TEST 6 FAILED: Energy conservation violation: diff = ${diff}`
);

// Test 7: 12-Month Annualization & Positive ROI Verification
const mockHourlyResults = Array.from({ length: 240 }, (_, i) => ({
  datetime: `2026-10-${String(Math.floor(i / 24) + 1).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00:00Z`,
  hour: i % 24,
  month: 10,
  solarZenithDeg: 45,
  solarElevationDeg: 45,
  solarAzimuthDeg: 180,
  poaIrradianceW: i % 24 >= 6 && i % 24 <= 18 ? 650 : 0,
  cellTempC: 35,
  solarDcPowerKw: i % 24 >= 6 && i % 24 <= 18 ? 2.5 : 0,
  solarAcPowerKw: i % 24 >= 6 && i % 24 <= 18 ? 2.4 : 0,
  loadKw: 0.8,
  directSolarUsedKw: i % 24 >= 6 && i % 24 <= 18 ? 0.8 : 0,
  batteryChargeKw: 0,
  batteryDischargeKw: 0,
  batterySocPercent: 0,
  gridExportKw: i % 24 >= 6 && i % 24 <= 18 ? 1.6 : 0,
  gridImportKw: i % 24 >= 6 && i % 24 <= 18 ? 0 : 0.8,
}));

const metrics = computeSimulationMetrics(mockHourlyResults, testConfig);
console.log(`[TEST 7 - Financials] Annual Gen: ${metrics.financials.annualGenerationKwh} kWh, 25-Yr Net: ₹${metrics.financials.twentyFiveYearSavingsInr.toLocaleString('en-IN')}, Payback: ${metrics.financials.paybackPeriodYears} yrs`);
assert(
  metrics.financials.twentyFiveYearSavingsInr > 0 && metrics.financials.paybackPeriodYears < 10,
  'TEST 7 PASSED: Robust positive ROI and realistic payback verified',
  'TEST 7 FAILED: Financial metrics returned unrealistic or negative return'
);

// Test 8: Synthetic 8,760h Weather Timezone Alignment & Realistic Bengaluru Yield
const syntheticBlr = generateSyntheticYearlyWeather(12.9716, 77.5946);
const simBlr = await runSolarSimulation(
  { name: 'Bengaluru', latitude: 12.9716, longitude: 77.5946 },
  testConfig,
  syntheticBlr,
  false
);
const specificYieldBlr = simBlr.financials.annualGenerationKwh / testConfig.systemCapacityKw;
console.log(`[TEST 8 - Synthetic 8760h] Hours: ${syntheticBlr.length}, Yield: ${simBlr.financials.annualGenerationKwh} kWh (${specificYieldBlr.toFixed(0)} kWh/kWp/yr)`);
assert(
  syntheticBlr.length === 8760 && specificYieldBlr > 1200 && specificYieldBlr < 2000,
  'TEST 8 PASSED: Synthetic 8,760h weather UTC alignment and realistic yield verified',
  `TEST 8 FAILED: Unexpected synthetic yield ${specificYieldBlr.toFixed(1)} kWh/kWp/yr`
);

// Test 9: Zero-Export Grid-Tied vs True Off-Grid Dispatch
const zeroExportConfig: PVSystemConfig = { ...testConfig, feedInTariffInr: 0, isOffGrid: false };
const zeroExportDispatch = dispatchHourlyEnergy(0.2, 1.0, { currentSocKwh: 0 }, zeroExportConfig);
const offGridConfig: PVSystemConfig = { ...testConfig, feedInTariffInr: 0, isOffGrid: true };
const offGridDispatch = dispatchHourlyEnergy(0.2, 1.0, { currentSocKwh: 0 }, offGridConfig);
console.log(`[TEST 9 - Zero-Export vs Off-Grid] Zero-export gridImport: ${zeroExportDispatch.gridImportKw} kW, Off-grid unmetLoad: ${offGridDispatch.unmetLoadKw} kW`);
assert(
  zeroExportDispatch.gridImportKw === 0.8 && zeroExportDispatch.unmetLoadKw === 0 &&
  offGridDispatch.gridImportKw === 0 && offGridDispatch.unmetLoadKw === 0.8,
  'TEST 9 PASSED: Zero-export grid-tied vs standalone off-grid dispatch strictly separated',
  'TEST 9 FAILED: Incorrect off-grid vs zero-export dispatch behavior'
);

// Test 10: Unprofitable System Payback > 25 Years
const expensiveConfig: PVSystemConfig = { ...testConfig, systemCostInr: 5000000 };
const expensiveMetrics = computeSimulationMetrics(mockHourlyResults, expensiveConfig);
console.log(`[TEST 10 - >25yr Payback] Payback: ${expensiveMetrics.financials.paybackPeriodYears} yrs, 25-Yr Net: ₹${expensiveMetrics.financials.twentyFiveYearSavingsInr.toLocaleString('en-IN')}`);
assert(
  expensiveMetrics.financials.paybackPeriodYears > 25 && expensiveMetrics.financials.twentyFiveYearSavingsInr < 0,
  'TEST 10 PASSED: Unprofitable system accurately reports payback > 25 years',
  `TEST 10 FAILED: Expected payback > 25, got ${expensiveMetrics.financials.paybackPeriodYears}`
);

// Test 11: All 36 States/UTs Tariff Schema + Public/Src JSON Parity
const srcTariffRaw = fs.readFileSync(path.resolve(process.cwd(), 'src/data/india-tariffs.json'), 'utf8');
const publicTariffRaw = fs.readFileSync(path.resolve(process.cwd(), 'public/india-tariffs.json'), 'utf8');
const tariffDb = getBundledIndiaTariffDatabase();
const uniqueCodes = new Set(tariffDb.states.map((s) => s.stateCode));
const uniqueNames = new Set(tariffDb.states.map((s) => s.stateName));
const allStatesValid = tariffDb.states.every((s) =>
  Boolean(s.stateCode && s.stateName && s.discom && s.regulator && s.sercUrl.startsWith('http')) &&
  s.effectiveFy === tariffDb.metadata.financialYear &&
  (s.billingCycle === 'monthly' || s.billingCycle === 'bimonthly') &&
  Array.isArray(s.domesticSlabs) &&
  s.domesticSlabs.length > 0 &&
  s.domesticSlabs[s.domesticSlabs.length - 1].upToUnits === null &&
  s.domesticSlabs.every((sl) => sl.rateInr > 0) &&
  s.fixedChargePerKwMonthInr >= 0 &&
  s.dutyPercent >= 0 &&
  s.commercialRateInr > 0 &&
  s.exportCreditInr > 0
);
const allPoliciesValid =
  Array.isArray(tariffDb.policies) &&
  tariffDb.policies.length > 0 &&
  tariffDb.policies.every((p) =>
    Boolean(p.id && p.name && p.authority && p.scope && p.summary && p.sourceUrl.startsWith('http')) &&
    ['Active', 'Updated', 'Upcoming', 'Retired'].includes(p.status)
  );
console.log(`[TEST 11 - 36-State Dataset] Count: ${tariffDb.states.length}, Policies: ${tariffDb.policies?.length ?? 0}, Parity: ${srcTariffRaw === publicTariffRaw}, CO2: ${tariffDb.metadata.co2FactorKgPerKwh}`);
assert(
  srcTariffRaw === publicTariffRaw &&
  tariffDb.states.length === 36 &&
  uniqueCodes.size === 36 &&
  uniqueNames.size === 36 &&
  /^\d{4}-\d{2}$/.test(tariffDb.metadata.financialYear) &&
  tariffDb.metadata.co2FactorKgPerKwh === 0.675 &&
  allStatesValid &&
  allPoliciesValid,
  'TEST 11 PASSED: All 36 Indian states/UTs tariff schema, policies catalog, and JSON parity verified',
  'TEST 11 FAILED: Tariff JSON parity or 36-state/policy schema validation failed'
);

// Test 12: Slab Billing Math, Alias Matching & Fiscal Year Rollover Check
const mhTariff = matchIndianStateTariff('Maharashtra', tariffDb)!;
const dlAliasTariff = matchIndianStateTariff('NCT of Delhi', tariffDb)!;
// Maharashtra 250 units, 0 kW fixed: (100 * 5.74 + 150 * 12.57) * 1.16 = (574 + 1885.5) * 1.16 = 2853.02
const mhBill250 = calculateMonthlyDomesticSlabBill(250, mhTariff, 0);
const fyFeb = getCurrentIndianFiscalYear(new Date('2026-02-15T00:00:00Z'));
const fyApr = getCurrentIndianFiscalYear(new Date('2026-04-01T00:00:00Z'));
const datasetStartYear = Number(tariffDb.metadata.financialYear.split('-')[0]);
const inDatasetFyDate = new Date(`${datasetStartYear}-06-15T00:00:00Z`);
const nextFyDate = new Date(`${datasetStartYear + 1}-04-01T00:00:00Z`);
console.log(`[TEST 12 - Slab Math] MH 250u: ₹${mhBill250}, DL Alias: ${dlAliasTariff?.stateCode}, FY Feb/Apr: ${fyFeb}/${fyApr}`);
assert(
  Math.abs(mhBill250 - 2853.02) < 0.05 &&
  dlAliasTariff?.stateCode === 'DL' &&
  matchIndianStateTariff('California', tariffDb) === undefined &&
  fyFeb === '2025-26' &&
  fyApr === '2026-27' &&
  !isTariffDatasetStale(tariffDb, inDatasetFyDate) &&
  isTariffDatasetStale(tariffDb, nextFyDate),
  'TEST 12 PASSED: Progressive slab math, state alias matching, and FY rollover logic verified',
  'TEST 12 FAILED: Slab math or FY rollover check failed'
);

// Test 13: PM Surya Ghar Subsidy (30k / 60k / 78k cap) & Net Capex Financial Deduction
const sub1 = calculatePmSuryaGharSubsidyInr(1, true);
const sub2 = calculatePmSuryaGharSubsidyInr(2, true);
const sub5 = calculatePmSuryaGharSubsidyInr(5, true);
const subComm = calculatePmSuryaGharSubsidyInr(5, false);
const subsidyMetrics = computeSimulationMetrics(mockHourlyResults, {
  ...testConfig,
  applyPmSuryaGharSubsidy: true,
});
console.log(`[TEST 13 - PM Surya Ghar] 1kW: ₹${sub1}, 2kW: ₹${sub2}, 5kW: ₹${sub5}, Net Capex: ₹${subsidyMetrics.financials.netCapexAfterSubsidyInr}`);
assert(
  sub1 === 30000 &&
  sub2 === 60000 &&
  sub5 === 78000 &&
  subComm === 0 &&
  subsidyMetrics.financials.pmSuryaGharSubsidyInr === 78000 &&
  subsidyMetrics.financials.netCapexAfterSubsidyInr === testConfig.systemCostInr - 78000 &&
  subsidyMetrics.financials.yearlyCashFlow[0] === -(testConfig.systemCostInr - 78000) &&
  subsidyMetrics.financials.paybackPeriodYears < metrics.financials.paybackPeriodYears,
  'TEST 13 PASSED: PM Surya Ghar 30k/60k/78k subsidy & Year 0/payback deduction verified',
  'TEST 13 FAILED: PM Surya Ghar subsidy math or capex deduction failed'
);

// Test 14: CEA 0.675 kg CO2/kWh Factor, India-Slab Monthly Accounting & Non-India Flat Fallback
const mhSlabMetrics = computeSimulationMetrics(mockHourlyResults, {
  ...testConfig,
  tariffMode: 'india-slab',
  stateCode: 'MH',
});
const nonIndiaFallbackMetrics = computeSimulationMetrics(mockHourlyResults, {
  ...testConfig,
  tariffMode: 'india-slab',
  stateCode: 'California',
});
const flatMetrics = computeSimulationMetrics(mockHourlyResults, {
  ...testConfig,
  tariffMode: 'flat',
});
const expectedCo2 = Math.round((metrics.financials.annualGenerationKwh * 0.675) / 100) / 10;
console.log(`[TEST 14 - CO2 & Fallback] CO2: ${metrics.financials.co2FactorKgPerKwh}, MH Slab Savings: ₹${mhSlabMetrics.financials.annualTotalSavingsInr}, Non-India Fallback Savings: ₹${nonIndiaFallbackMetrics.financials.annualTotalSavingsInr}`);
assert(
  metrics.financials.co2FactorKgPerKwh === 0.675 &&
  metrics.financials.carbonOffsetTonnesPerYear === expectedCo2 &&
  mhSlabMetrics.financials.annualBillWithoutSolarInr > mhSlabMetrics.financials.annualBillWithSolarInr &&
  mhSlabMetrics.monthly.every((m) => typeof m.billSavingsInr === 'number') &&
  nonIndiaFallbackMetrics.financials.annualTotalSavingsInr === flatMetrics.financials.annualTotalSavingsInr,
  'TEST 14 PASSED: CEA 0.675 CO2 factor, India slab net metering, and non-India flat fallback verified',
  'TEST 14 FAILED: CO2 factor, India slab accounting, or non-India flat fallback failed'
);

if (testsFailed > 0) {
  console.error(`\n❌ VERIFICATION FAILED: ${testsFailed} test(s) failed.`);
  process.exit(1);
} else {
  console.log('\n--- ALL 14 PHYSICS & FINANCIAL ENGINE TESTS PASSED (0 ERRORS) ---');
  process.exit(0);
}
