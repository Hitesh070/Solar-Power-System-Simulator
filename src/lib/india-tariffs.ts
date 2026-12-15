import bundledTariffsData from '../data/india-tariffs.json';

export interface DomesticSlab {
  upToUnits: number | null;
  rateInr: number;
}

export interface StateTariff {
  stateCode: string;
  stateName: string;
  discom: string;
  regulator: string;
  sercUrl: string;
  effectiveFy: string;
  billingCycle: 'monthly' | 'bimonthly';
  domesticSlabs: DomesticSlab[];
  fixedChargePerKwMonthInr: number;
  dutyPercent: number;
  commercialRateInr: number;
  exportCreditInr: number;
  note: string;
}

export interface SubsidyConfig {
  schemeName: string;
  tier1RatePerKwInr: number;
  tier1MaxKw: number;
  tier2RatePerKwInr: number;
  tier2MaxKw: number;
  maxSubsidyInr: number;
}

export interface SolarPolicy {
  id: string;
  name: string;
  authority: string;
  scope: string;
  category: string;
  status: 'Active' | 'Updated' | 'Upcoming' | 'Retired';
  effectiveFy: string;
  lastChecked: string;
  summary: string;
  sourceUrl: string;
}

export interface IndiaTariffDatabase {
  metadata: {
    financialYear: string;
    lastVerified: string;
    co2FactorKgPerKwh: number;
    ceaVersion: string;
    subsidyConfig?: SubsidyConfig;
  };
  states: StateTariff[];
  policies?: SolarPolicy[];
}

const BUNDLED_TARIFF_DB = bundledTariffsData as IndiaTariffDatabase;

export const CEA_CO2_FACTOR_KG_PER_KWH = BUNDLED_TARIFF_DB.metadata.co2FactorKgPerKwh;

let cachedTariffDb: IndiaTariffDatabase | null = null;

/**
 * Returns the bundled India tariff database synchronously.
 */
export function getBundledIndiaTariffDatabase(): IndiaTariffDatabase {
  return BUNDLED_TARIFF_DB;
}

/**
 * Loads /india-tariffs.json in the browser with bundled JSON fallback.
 */
export async function loadIndiaTariffDatabase(
  forceRefresh: boolean = false
): Promise<IndiaTariffDatabase> {
  if (!forceRefresh && cachedTariffDb) {
    return cachedTariffDb;
  }

  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    try {
      const res = await fetch('/india-tariffs.json', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const parsed = (await res.json()) as IndiaTariffDatabase;
        if (parsed?.metadata?.financialYear && Array.isArray(parsed.states) && parsed.states.length > 0) {
          cachedTariffDb = parsed;
          return parsed;
        }
      }
    } catch {
      // Fall back to bundled JSON when offline or running outside browser origin
    }
  }

  cachedTariffDb = BUNDLED_TARIFF_DB;
  return BUNDLED_TARIFF_DB;
}

/**
 * Returns the Indian Fiscal Year string (Apr 1 - Mar 31), e.g. "2025-26".
 */
export function getCurrentIndianFiscalYear(date: Date = new Date()): string {
  const month = date.getMonth() + 1; // 1-12
  const year = date.getFullYear();
  const startYear = month >= 4 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

/**
 * Returns true if the dataset's financialYear lags behind the current Indian FY.
 */
export function isTariffDatasetStale(
  db: IndiaTariffDatabase = BUNDLED_TARIFF_DB,
  now: Date = new Date()
): boolean {
  return db.metadata.financialYear !== getCurrentIndianFiscalYear(now);
}

/**
 * Calculates monthly residential electricity bill (INR) across progressive slabs,
 * sanctioned-load fixed charges, and state electricity duty.
 */
export function calculateMonthlyDomesticSlabBill(
  unitsKwh: number,
  tariff: StateTariff,
  sanctionedLoadKw: number = 0
): number {
  const units = Math.max(0, unitsKwh);
  let energyChargeInr = 0;
  let prevLimit = 0;

  for (const slab of tariff.domesticSlabs) {
    if (units <= prevLimit) break;
    const slabUnits =
      slab.upToUnits === null
        ? units - prevLimit
        : Math.min(units, slab.upToUnits) - prevLimit;
    if (slabUnits > 0) {
      energyChargeInr += slabUnits * slab.rateInr;
    }
    if (slab.upToUnits === null) break;
    prevLimit = slab.upToUnits;
  }

  const fixedChargeInr = Math.max(0, sanctionedLoadKw) * tariff.fixedChargePerKwMonthInr;
  const subtotalInr = energyChargeInr + fixedChargeInr;
  const dutyInr = subtotalInr * (tariff.dutyPercent / 100);
  return Math.round((subtotalInr + dutyInr) * 100) / 100;
}

/**
 * Computes PM Surya Ghar: Muft Bijli Yojana Central Financial Assistance (INR)
 * using metadata.subsidyConfig from india-tariffs.json (with statutory defaults).
 */
export function calculatePmSuryaGharSubsidyInr(
  capacityKw: number,
  isResidentialGridTied: boolean,
  db: IndiaTariffDatabase = BUNDLED_TARIFF_DB
): number {
  if (!isResidentialGridTied || capacityKw <= 0) return 0;
  const cfg = db.metadata.subsidyConfig;
  const t1Rate = cfg?.tier1RatePerKwInr ?? 30000;
  const t1Max = cfg?.tier1MaxKw ?? 2;
  const t2Rate = cfg?.tier2RatePerKwInr ?? 18000;
  const t2Max = cfg?.tier2MaxKw ?? 3;
  const maxCap = cfg?.maxSubsidyInr ?? 78000;

  const subsidy =
    t1Rate * Math.min(capacityKw, t1Max) +
    t2Rate * Math.max(0, Math.min(capacityKw, t2Max) - t1Max);
  return Math.min(maxCap, Math.round(subsidy));
}

/**
 * Returns active/updated/upcoming central and state-specific solar policies
 * from the tariff database, prioritizing state-specific policies first.
 */
export function getApplicablePolicies(
  db: IndiaTariffDatabase = BUNDLED_TARIFF_DB,
  stateCode?: string
): SolarPolicy[] {
  const list = db.policies ?? [];
  const normalized = stateCode?.trim().toUpperCase();
  const stateMatches = normalized
    ? list.filter((p) => p.scope.toUpperCase() === normalized && p.status !== 'Retired')
    : [];
  const centralMatches = list.filter(
    (p) => p.scope.toUpperCase() === 'CENTRAL' && p.status !== 'Retired'
  );
  return [...stateMatches, ...centralMatches];
}

const STATE_ALIASES: Record<string, string> = {
  'nct of delhi': 'DL',
  'new delhi': 'DL',
  'delhi nct': 'DL',
  pondicherry: 'PY',
  orissa: 'OD',
  uttaranchal: 'UK',
  'andaman and nicobar': 'AN',
  'dadra and nagar haveli': 'DN',
  'daman and diu': 'DN',
  'jammu kashmir': 'JK',
  'jammu and kashmir': 'JK',
};

function normalizeStateKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Matches an Indian state/UT name or 2-letter stateCode against the tariff database.
 * Returns undefined for non-Indian jurisdictions.
 */
export function matchIndianStateTariff(
  stateNameOrCode?: string | null,
  db: IndiaTariffDatabase = BUNDLED_TARIFF_DB
): StateTariff | undefined {
  if (!stateNameOrCode || !stateNameOrCode.trim()) return undefined;

  const trimmed = stateNameOrCode.trim();
  const codeMatch = db.states.find(
    (s) => s.stateCode.toLowerCase() === trimmed.toLowerCase()
  );
  if (codeMatch) return codeMatch;

  const normalized = normalizeStateKey(trimmed);
  if (!normalized) return undefined;

  const aliasCode = STATE_ALIASES[normalized];
  if (aliasCode) {
    return db.states.find((s) => s.stateCode === aliasCode);
  }

  return db.states.find((s) => normalizeStateKey(s.stateName) === normalized);
}
