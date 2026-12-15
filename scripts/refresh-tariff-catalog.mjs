#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC_PATH = path.join(ROOT, 'src', 'data', 'india-tariffs.json');
const PUB_PATH = path.join(ROOT, 'public', 'india-tariffs.json');
const REPORT_PATH = path.join(ROOT, 'tariff-refresh-report.md');

function getIstParts(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const startYear = month >= 4 ? year : year - 1;
  const currentFy = `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
  return { isoDate, currentFy };
}

async function probeUrl(label, url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'SolarGrid-TariffChecker/1.0' },
    });
    return { label, url, status: res.status, ok: res.ok };
  } catch (err) {
    return { label, url, status: 0, ok: false, error: err?.name || 'Error' };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSolarPolicyHeadlines(timeoutMs = 10000) {
  const rssUrl = 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Reg=3';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(rssUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'SolarGrid-TariffChecker/1.0' },
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    const keywords = /solar|rooftop|surya ghar|mnre|almm|kusum|tariff|net metering|photovoltaic|renewable/i;
    const matches = [];
    for (const match of items) {
      const block = match[1];
      const title = (block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/)?.[1] || '').trim();
      const link = (block.match(/<link>([\s\S]*?)<\/link>/)?.[1] || '').trim();
      const pubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || '').trim();
      if (title && keywords.test(title)) {
        matches.push({ title, link, pubDate });
      }
      if (matches.length >= 8) break;
    }
    return matches;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const srcRaw = fs.readFileSync(SRC_PATH, 'utf8');
  const pubRaw = fs.readFileSync(PUB_PATH, 'utf8');
  const hadParity = srcRaw === pubRaw;

  const db = JSON.parse(srcRaw);
  const { isoDate, currentFy } = getIstParts();
  const previousFy = db.metadata.financialYear;
  const fyRolledOver = previousFy !== currentFy;

  const corePortals = [
    { label: 'MNRE', url: 'https://mnre.gov.in' },
    { label: 'PM Surya Ghar', url: 'https://pmsuryaghar.gov.in' },
    { label: 'CEA', url: 'https://cea.nic.in' },
    { label: 'CERC', url: 'https://cercind.gov.in' },
  ];

  const coreResults = await Promise.all(
    corePortals.map((p) => probeUrl(p.label, p.url))
  );

  // Probe state SERC URLs in batches of 6
  const sercResults = [];
  for (let i = 0; i < db.states.length; i += 6) {
    const batch = db.states.slice(i, i + 6);
    const batchRes = await Promise.all(
      batch.map((s) => probeUrl(`${s.stateCode} (${s.regulator})`, s.sercUrl, 8000))
    );
    sercResults.push(...batchRes);
  }

  const headlines = await fetchSolarPolicyHeadlines();

  // Update metadata & policy timestamps; roll FY if needed
  db.metadata.lastVerified = isoDate;
  if (fyRolledOver) {
    db.metadata.financialYear = currentFy;
    for (const s of db.states) {
      s.effectiveFy = currentFy;
    }
  }
  if (Array.isArray(db.policies)) {
    for (const p of db.policies) {
      p.lastChecked = isoDate;
      if (fyRolledOver && p.status !== 'Retired') {
        p.effectiveFy = currentFy;
      }
    }
  }

  const formatted = JSON.stringify(db, null, 2) + '\n';
  if (!dryRun) {
    fs.writeFileSync(SRC_PATH, formatted, 'utf8');
    fs.writeFileSync(PUB_PATH, formatted, 'utf8');
  }

  const sercReachable = sercResults.filter((r) => r.status > 0 && r.status < 500).length;
  const unreachableSercs = sercResults.filter((r) => r.status === 0 || r.status >= 500);

  const reportLines = [
    `## India Tariff & Solar Policy Refresh (${isoDate} IST)`,
    ``,
    `- **Previous Dataset FY:** \`${previousFy}\``,
    `- **Current Indian FY:** \`${currentFy}\` (${fyRolledOver ? 'FY rollover detected and updated' : 'up to date'})`,
    `- **JSON Parity Before Run:** \`${hadParity}\``,
    `- **CEA Carbon Baseline:** \`${db.metadata.co2FactorKgPerKwh} kg CO2/kWh\` (${db.metadata.ceaVersion})`,
    `- **Tracked Policies:** ${Array.isArray(db.policies) ? db.policies.length : 0}`,
    `- **SERC Portals Reachable:** ${sercReachable}/${db.states.length}`,
    ``,
    `### National Portal Status`,
    ...coreResults.map((r) => `- **${r.label}**: HTTP ${r.status || 'ERR'} (${r.url})`),
    ``,
  ];

  if (headlines.length > 0) {
    reportLines.push(`### Recent PIB Solar / MNRE Headlines`);
    for (const h of headlines) {
      reportLines.push(`- [${h.title}](${h.link}) (${h.pubDate})`);
    }
    reportLines.push(``);
  }

  if (unreachableSercs.length > 0) {
    reportLines.push(`### SERC Portals Requiring Manual Check`);
    for (const u of unreachableSercs) {
      reportLines.push(`- ${u.label}: HTTP ${u.status || u.error || 'ERR'} (${u.url})`);
    }
    reportLines.push(``);
  }

  reportLines.push(
    `### Reviewer Checklist`,
    `- [ ] Confirm any new FY ${currentFy} SERC domestic slab or export credit revisions`,
    `- [ ] Review new MNRE/PIB solar headlines and add/update entries in \`policies\` if needed`,
    `- [ ] Confirm all 14 \`npm test\` checks and \`npm run build\` pass before merging`
  );

  if (!dryRun) {
    fs.writeFileSync(REPORT_PATH, reportLines.join('\n') + '\n', 'utf8');
  }

  console.log(
    `Refreshed tariff catalog: FY=${db.metadata.financialYear}, verified=${isoDate}, SERC reachable=${sercReachable}/${db.states.length}, headlines=${headlines.length}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
