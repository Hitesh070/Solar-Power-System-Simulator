import {
  HourlySimulationResult,
  MonthlySummary,
  FinancialMetrics,
  PVSystemConfig,
} from '../types/solar';
import {
  CEA_CO2_FACTOR_KG_PER_KWH,
  calculateMonthlyDomesticSlabBill,
  calculatePmSuryaGharSubsidyInr,
  getBundledIndiaTariffDatabase,
  IndiaTariffDatabase,
  matchIndianStateTariff,
  StateTariff,
} from './india-tariffs';

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function evaluateSlabMonth(
  m: MonthlySummary,
  tariff: StateTariff,
  sanctionedLoadKw: number,
  degradationFactor: number,
  tariffFactor: number,
  exportCreditRateInr: number
) {
  const preSolarBill =
    calculateMonthlyDomesticSlabBill(m.loadKwh, tariff, sanctionedLoadKw) * tariffFactor;
  const monthImport = m.gridImportKwh + m.selfConsumptionKwh * (1 - degradationFactor);
  const monthExport = m.gridExportKwh * degradationFactor;
  const netImport = Math.max(0, monthImport - monthExport);
  const netSurplus = Math.max(0, monthExport - monthImport);
  const postSolarGridBill =
    calculateMonthlyDomesticSlabBill(netImport, tariff, sanctionedLoadKw) * tariffFactor;
  const exportCredit = netSurplus * exportCreditRateInr;
  return { preSolarBill, postSolarGridBill, exportCredit };
}

/**
 * Computes 12-month aggregated summaries and 25-year financial metrics.
 * Evaluates real 8,760-hour simulations directly, or applies rigorous normalized seasonal insolation weighting.
 */
export function computeSimulationMetrics(
  hourly: HourlySimulationResult[],
  config: PVSystemConfig,
  tariffDb: IndiaTariffDatabase = getBundledIndiaTariffDatabase()
): { monthly: MonthlySummary[]; financials: FinancialMetrics } {
  const monthlyMap = new Map<number, {
    solarYieldKwh: number;
    loadKwh: number;
    gridImportKwh: number;
    gridExportKwh: number;
    selfConsumptionKwh: number;
    poaSum: number;
    hoursCount: number;
    unmetLoadKwh: number;
  }>();

  for (let m = 1; m <= 12; m++) {
    monthlyMap.set(m, {
      solarYieldKwh: 0,
      loadKwh: 0,
      gridImportKwh: 0,
      gridExportKwh: 0,
      selfConsumptionKwh: 0,
      poaSum: 0,
      hoursCount: 0,
      unmetLoadKwh: 0,
    });
  }

  const totalHours = hourly.length;
  // Consider full-year if we have near 8,760 hours (at least 8,000 hours)
  const isFullYear = totalHours >= 8000;

  hourly.forEach((rec) => {
    const bucket = monthlyMap.get(rec.month);
    if (bucket) {
      bucket.solarYieldKwh += rec.solarAcPowerKw;
      bucket.loadKwh += rec.loadKw;
      bucket.gridImportKwh += rec.gridImportKw;
      bucket.gridExportKwh += rec.gridExportKw;
      bucket.selfConsumptionKwh += (rec.directSolarUsedKw + rec.batteryDischargeKw);
      bucket.poaSum += rec.poaIrradianceW;
      bucket.hoursCount += 1;
      bucket.unmetLoadKwh += rec.unmetLoadKw || 0;
    }
  });

  const isOffGrid = Boolean(config.isOffGrid);

  // Normalized monthly insolation distribution for India (strictly sums to 1.000)
  // Summer peak in April/May (~11%), monsoon cloud cover dip in July/August (~6.5%), winter clarity in Nov/Feb (~8%)
  const rawMonthWeights = [0.075, 0.085, 0.105, 0.115, 0.110, 0.080, 0.065, 0.065, 0.080, 0.085, 0.075, 0.070];
  const weightSum = rawMonthWeights.reduce((a, b) => a + b, 0);
  const monthWeights = rawMonthWeights.map((w) => w / weightSum);
  const daysInMonths = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

  // If sample period, extract empirical yield & dispatch efficiency
  const sampleDays = Math.max(1, totalHours / 24);
  const totalSampleSolarKwh = hourly.reduce((sum, rec) => sum + rec.solarAcPowerKw, 0);
  const totalSampleDirectUsedKwh = hourly.reduce((sum, rec) => sum + rec.directSolarUsedKw, 0);
  const totalSampleBatteryDischargeKwh = hourly.reduce((sum, rec) => sum + rec.batteryDischargeKw, 0);
  const avgSamplePoa = totalHours > 0 ? hourly.reduce((sum, rec) => sum + rec.poaIrradianceW, 0) / totalHours : 0;

  const avgDailySolarKwh = totalSampleSolarKwh / sampleDays;
  const annualBaseSolarKwh = avgDailySolarKwh * 365.25;
  const sampleSelfConsumptionKwh = totalSampleDirectUsedKwh + totalSampleBatteryDischargeKwh;
  const selfConsumptionRatio = totalSampleSolarKwh > 0
    ? Math.min(1.0, Math.max(0.2, sampleSelfConsumptionKwh / totalSampleSolarKwh))
    : 0.8;

  const monthly: MonthlySummary[] = [];

  for (let m = 1; m <= 12; m++) {
    const b = monthlyMap.get(m)!;
    const monthWeight = monthWeights[m - 1];
    const monthDays = daysInMonths[m - 1];

    const solarYield = isFullYear
      ? b.solarYieldKwh
      : (annualBaseSolarKwh * monthWeight);

    const load = isFullYear
      ? b.loadKwh
      : (config.dailyConsumptionKwh * monthDays);

    const selfConsumption = isFullYear
      ? b.selfConsumptionKwh
      : Math.min(load, solarYield * selfConsumptionRatio);

    const gridExport = isFullYear
      ? b.gridExportKwh
      : (isOffGrid ? 0 : Math.max(0, solarYield - selfConsumption));

    const gridImport = isFullYear
      ? b.gridImportKwh
      : (isOffGrid ? 0 : Math.max(0, load - selfConsumption));

    const avgPoa = isFullYear && b.hoursCount > 0
      ? Math.round(b.poaSum / b.hoursCount)
      : Math.round(avgSamplePoa * (monthWeight / (1 / 12)));

    monthly.push({
      month: m,
      monthName: MONTH_NAMES[m - 1],
      solarYieldKwh: Math.round(solarYield),
      loadKwh: Math.round(load),
      gridImportKwh: Math.round(gridImport),
      gridExportKwh: Math.round(gridExport),
      selfConsumptionKwh: Math.round(selfConsumption),
      averagePoaW: Math.round(avgPoa),
    });
  }

  // Calculate annual totals
  const annualGenerationKwh = Math.round(
    monthly.reduce((sum, item) => sum + item.solarYieldKwh, 0)
  );
  const annualLoadKwh = Math.round(
    monthly.reduce((sum, item) => sum + item.loadKwh, 0)
  );
  const annualSelfConsumptionKwh = Math.round(
    monthly.reduce((sum, item) => sum + item.selfConsumptionKwh, 0)
  );
  const annualGridExportKwh = Math.round(
    monthly.reduce((sum, item) => sum + item.gridExportKwh, 0)
  );

  // Financial calculations in INR
  // Self-consumed solar offsets DISCOM retail power bill (or avoided diesel @ ₹22/kWh default for off-grid)
  const effectiveRetailRate = isOffGrid
    ? (config.offGridDieselRateInr ?? 22.0)
    : config.gridElectricityRateInr;

  const matchedStateTariff =
    config.tariffMode === 'india-slab' && !isOffGrid && config.loadProfileType !== 'commercial'
      ? matchIndianStateTariff(config.stateCode, tariffDb)
      : undefined;
  const sanctionedLoadKw = Math.max(1, Math.round(config.systemCapacityKw));

  let annualGridSavingsInr: number;
  let annualFeedInRevenueInr: number;
  let annualBillWithoutSolarInr: number;
  let annualBillWithSolarInr: number;

  if (matchedStateTariff) {
    let preSolarSum = 0;
    let postSolarNetSum = 0;
    let gridSavingsSum = 0;
    let exportCreditSum = 0;

    for (const m of monthly) {
      const { preSolarBill, postSolarGridBill, exportCredit } = evaluateSlabMonth(
        m,
        matchedStateTariff,
        sanctionedLoadKw,
        1,
        1,
        config.feedInTariffInr
      );
      const monthGridSavings = preSolarBill - postSolarGridBill;
      m.billSavingsInr = Math.round(monthGridSavings + exportCredit);

      preSolarSum += preSolarBill;
      postSolarNetSum += postSolarGridBill - exportCredit;
      gridSavingsSum += monthGridSavings;
      exportCreditSum += exportCredit;
    }

    annualGridSavingsInr = Math.round(gridSavingsSum);
    annualFeedInRevenueInr = Math.round(exportCreditSum);
    annualBillWithoutSolarInr = Math.round(preSolarSum);
    annualBillWithSolarInr = Math.round(postSolarNetSum);
  } else {
    for (const m of monthly) {
      const monthGridSavings = m.selfConsumptionKwh * effectiveRetailRate;
      const monthExport = isOffGrid ? 0 : m.gridExportKwh * config.feedInTariffInr;
      m.billSavingsInr = Math.round(monthGridSavings + monthExport);
    }

    annualGridSavingsInr = Math.round(annualSelfConsumptionKwh * effectiveRetailRate);
    annualFeedInRevenueInr = isOffGrid ? 0 : Math.round(annualGridExportKwh * config.feedInTariffInr);
    annualBillWithoutSolarInr = Math.round(annualLoadKwh * effectiveRetailRate);
    annualBillWithSolarInr = Math.round(
      annualBillWithoutSolarInr - (annualGridSavingsInr + annualFeedInRevenueInr)
    );
  }

  const annualTotalSavingsInr = annualGridSavingsInr + annualFeedInRevenueInr;

  const selfConsumptionPercent = annualGenerationKwh > 0
    ? Math.min(100, Math.round((annualSelfConsumptionKwh / annualGenerationKwh) * 100))
    : 0;

  const solarFractionPercent = annualLoadKwh > 0
    ? Math.min(100, Math.round((annualSelfConsumptionKwh / annualLoadKwh) * 100))
    : 0;

  // PM Surya Ghar Central Financial Assistance (optional residential grid-tied toggle)
  const isResidentialGridTied = !isOffGrid && config.loadProfileType !== 'commercial';
  const pmSuryaGharSubsidyInr = config.applyPmSuryaGharSubsidy
    ? calculatePmSuryaGharSubsidyInr(config.systemCapacityKw, isResidentialGridTied)
    : 0;
  const netCapexAfterSubsidyInr = Math.max(0, config.systemCostInr - pmSuryaGharSubsidyInr);

  // 25-Year Cumulative Cash Flow Model for India
  // Standard financial parameters: 6% real discount rate, 3.5% tariff escalation
  const discountRate = 0.06;
  const utilityEscalationRate = isOffGrid ? 0.04 : 0.035;
  const degradationRate = config.annualDegradationPercent / 100; // 0.5%/yr

  // Hardware lifecycle replacements:
  const inverterReplacementYear = 12;
  const inverterCostInr = Math.round(config.inverterCapacityKw * 10000); // ~₹10,000/kW

  // Battery replacement at Year 10 (LFP ~10-year / 6,000 cycle lifespan)
  const batteryReplacementYear = 10;
  const batteryReplacementCostInr = config.hasBattery
    ? Math.round(config.batteryCapacityKwh * 18000) // ~₹18,000/kWh replacement cost in Year 10
    : 0;

  const omCostPerYearBase = Math.round(config.systemCapacityKw * 500); // ₹500/kW/yr maintenance

  const yearlyCashFlow: number[] = [-netCapexAfterSubsidyInr];
  let cumulativeCash = -netCapexAfterSubsidyInr;
  let discountedEnergySum = 0;
  let discountedCostSum = netCapexAfterSubsidyInr;
  let paybackPeriodYears = 99;

  for (let year = 1; year <= 25; year++) {
    const degradationFactor = Math.pow(1 - degradationRate, year - 1);
    const yearSolarKwh = annualGenerationKwh * degradationFactor;
    const tariffFactor = Math.pow(1 + utilityEscalationRate, year - 1);

    let yearSavings = 0;
    if (matchedStateTariff) {
      for (const m of monthly) {
        const { preSolarBill, postSolarGridBill, exportCredit } = evaluateSlabMonth(
          m,
          matchedStateTariff,
          sanctionedLoadKw,
          degradationFactor,
          tariffFactor,
          config.feedInTariffInr
        );
        yearSavings += (preSolarBill - postSolarGridBill) + exportCredit;
      }
    } else {
      const yearSelfConsumptionKwh = annualSelfConsumptionKwh * degradationFactor;
      const yearExportKwh = annualGridExportKwh * degradationFactor;
      const currentRate = effectiveRetailRate * tariffFactor;
      const currentExportRate = isOffGrid ? 0 : config.feedInTariffInr;
      yearSavings = (yearSelfConsumptionKwh * currentRate) + (yearExportKwh * currentExportRate);
    }

    // O&M with mild 3% inflation
    let yearExpenses = Math.round(omCostPerYearBase * Math.pow(1.03, year - 1));

    if (year === inverterReplacementYear) {
      yearExpenses += inverterCostInr;
    }
    if (year === batteryReplacementYear && config.hasBattery) {
      yearExpenses += batteryReplacementCostInr;
    }

    const netYearCash = yearSavings - yearExpenses;
    cumulativeCash += netYearCash;
    yearlyCashFlow.push(Math.round(cumulativeCash));

    if (cumulativeCash >= 0 && paybackPeriodYears === 99) {
      const prevCash = yearlyCashFlow[year - 1];
      const denom = cumulativeCash - prevCash;
      const fraction = denom > 0 ? Math.abs(prevCash) / denom : 0;
      paybackPeriodYears = Math.round((year - 1 + fraction) * 10) / 10;
    }

    const discountFactor = Math.pow(1 + discountRate, year);
    discountedEnergySum += yearSolarKwh / discountFactor;
    discountedCostSum += yearExpenses / discountFactor;
  }

  if (paybackPeriodYears === 99 && cumulativeCash < 0) {
    paybackPeriodYears = 99;
  } else if (paybackPeriodYears === 99) {
    paybackPeriodYears = netCapexAfterSubsidyInr > 0 && annualTotalSavingsInr > 0
      ? Math.round((netCapexAfterSubsidyInr / annualTotalSavingsInr) * 10) / 10
      : 25;
  }

  const totalUnmetLoadKwh = hourly.reduce((sum, rec) => sum + (rec.unmetLoadKw || 0), 0);
  const lpspPercent = isOffGrid && annualLoadKwh > 0
    ? Math.min(100, Math.round((totalUnmetLoadKwh / annualLoadKwh) * 1000) / 10)
    : undefined;

  // Levelized Cost of Energy (₹/kWh)
  // For solar generation: LCOE = (Capex_PV + PV_expenses) / PV_generation
  const lcoe = discountedEnergySum > 0
    ? Math.round((discountedCostSum / discountedEnergySum) * 100) / 100
    : 2.80;

  // Environmental Metrics for India (CEA Version 22.0 FY 2025-26 weighted average: 0.675 kg CO2/kWh)
  const co2FactorKgPerKwh = CEA_CO2_FACTOR_KG_PER_KWH;
  const carbonOffsetTonnesPerYear = Math.round((annualGenerationKwh * co2FactorKgPerKwh) / 100) / 10;
  const equivalentTreesPlanted = Math.round(carbonOffsetTonnesPerYear * 45);

  return {
    monthly,
    financials: {
      annualGenerationKwh,
      annualLoadKwh,
      annualGridSavingsInr,
      annualFeedInRevenueInr,
      annualTotalSavingsInr,
      selfConsumptionPercent,
      solarFractionPercent,
      paybackPeriodYears,
      twentyFiveYearSavingsInr: Math.round(cumulativeCash),
      levelizedCostOfEnergyInrPerKwh: lcoe,
      carbonOffsetTonnesPerYear,
      equivalentTreesPlanted,
      yearlyCashFlow,
      lpspPercent,
      pmSuryaGharSubsidyInr,
      netCapexAfterSubsidyInr,
      annualBillWithoutSolarInr,
      annualBillWithSolarInr,
      co2FactorKgPerKwh,
    },
  };
}

export function formatINR(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)} Lakh`;
  }
  return `${sign}₹${abs.toLocaleString('en-IN')}`;
}
