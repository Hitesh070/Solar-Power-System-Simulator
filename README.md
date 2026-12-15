# Solar Grid: Solar Power System Simulator

<p align="center">
  <a href="https://solar-power-system-simulator.vercel.app">
    <img src="https://img.shields.io/badge/Live_Demo-solar--power--system--simulator.vercel.app-0070F3?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
  </a>
  <img src="https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 18" />
  <img src="https://img.shields.io/badge/TypeScript-5.4-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Three.js-0.165-000000?style=for-the-badge&logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3.4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Vite-7.3-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 7.3" />
  <img src="https://img.shields.io/badge/Discom_Net--Metering-36_States_%26_UTs-F59E0B?style=for-the-badge" alt="Discom Net-Metering" />
  <img src="https://img.shields.io/badge/Analytics-Vercel-black?style=for-the-badge&logo=vercel" alt="Vercel Analytics" />
  <img src="https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge" alt="License MIT" />
</p>

Solar Grid is a browser-based photovoltaic (PV) and battery storage simulator built for **Indian rooftop solar conditions**. It runs 8,760-hour time-series simulations using Open-Meteo satellite irradiance, models flat reinforced cement concrete (RCC) terrace layouts in Three.js, and calculates 25-year indicative returns across all 36 Indian State and Union Territory FY 2025-26 DISCOM tariff schedules.

> **Disclaimer:** Solar Grid provides informational and educational estimates only. Simulated yields, utility bill savings, BOM equipment prices, subsidies, and ROI projections are not actual vendor quotes, binding DISCOM bills, or professional engineering/financial advice. Always verify site shading, structural safety, and active tariff orders before purchasing.

---

## Table of Contents
- [1. Project Overview](#1-project-overview)
- [2. Background & Scope](#2-background--scope)
  - [Problem Statement](#problem-statement)
  - [Engineering Approach](#engineering-approach)
  - [Project Objectives](#project-objectives)
  - [Intended Applications](#intended-applications)
- [3. Key Features](#3-key-features)
- [4. System Architecture & Physics](#4-system-architecture--physics)
- [5. Technology Stack](#5-technology-stack)
- [6. Repository Structure](#6-repository-structure)
- [7. Hardware Requirements](#7-hardware-requirements)
- [8. Software Requirements](#8-software-requirements)
- [9. Installation and Setup](#9-installation-and-setup)
- [10. Usage Instructions](#10-usage-instructions)
- [11. System Workflow](#11-system-workflow)
- [12. API & Automation Documentation](#12-api--automation-documentation)
- [13. Verification & Benchmarks](#13-verification--benchmarks)
- [14. Configuration](#14-configuration)
- [15. Troubleshooting](#15-troubleshooting)
- [16. Future Improvements](#16-future-improvements)
- [17. Contributing](#17-contributing)
- [18. License](#18-license)
- [19. Acknowledgements and References](#19-acknowledgements-and-references)
- [20. Author / Project Maintainer](#20-author--project-maintainer)

---

## 1. Project Overview

Solar Grid computes deterministic hourly PV generation, battery dispatch, and utility billing inside the browser. Generic calculators rely on monthly average peak sun hours and flat export assumptions. Solar Grid runs hour-by-hour irradiance transposition, Faiman cell thermodynamics, part-load inverter efficiency curves, and Indian SERC domestic unit-slab billing.

---

## 2. Background & Scope

### Problem Statement
Generic solar estimators introduce large errors on Indian urban installations:
1. **Flat Terrace Context**: Indian residential rooftops feature boundary parapet walls, staircase headrooms (mumty rooms), and overhead water tanks that affect layout planning.
2. **Coarse Irradiance Math**: Simple cosine projections miss circumsolar diffuse anisotropy, ground albedo reflection, and glass incidence-angle reflection losses.
3. **Mismatched Utility Billing**: Flat-rate calculators ignore telescopic unit slabs, fixed monthly demand charges, electricity duties, net-metering export credit caps, and PM Surya Ghar central subsidies.

### Engineering Approach
Solar Grid pairs an 8,760-hour physics core with an Indian tariff engine:
- **Spencer / NOAA Solar Geometry**: Computes solar zenith, elevation, azimuth, and equation of time with atmospheric refraction correction.
- **Hay-Davies POA & ASHRAE IAM**: Transposes GHI, DNI, and DHI onto tilted modules using eccentricity-corrected extraterrestrial irradiance ($I_0$) and ASHRAE glass reflection loss ($b_0 = 0.05$).
- **Faiman Thermal Model (IEC 61853)**: Computes cell operating temperature ($T_{\text{cell}}$) from POA irradiance, ambient temperature, and roof-adjusted wind velocity ($v_{\text{roof}} = 0.76 \cdot v_{10\text{m}}$).
- **3D Terrace Studio (Visual Inspection)**: Renders concrete parapets, a mumty room, an overhead water tank, and elevated GI-mounted panels in Three.js with dynamic shadows (`PCFSoftShadowMap`) for layout inspection. Visual 3D obstacle shadows are not subtracted from the 8,760-hour electrical yield calculation.
- **36 State/UT Financial Engine**: Computes 25-year net cash flows, LCOE, payback period, and carbon offset using verified FY 2025-26 SERC/DISCOM tariff orders, optional PM Surya Ghar CFA subsidies, and the CEA Version 22.0 grid emission factor.

### Project Objectives
- Match the NREL SPA (Reda & Andreas 2004) solar position benchmark within $\pm 0.4^\circ$ zenith and $\pm 0.5^\circ$ azimuth.
- Run 8,760-hour simulations with part-load inverter efficiency curves, AC clipping, and Faiman thermal derating.
- Model FY 2025-26 net-metering cash flows across all 36 Indian States and Union Territories, including domestic unit slabs, fixed charges, electricity duty, and optional PM Surya Ghar subsidies.

### Intended Applications
- Residential rooftop PV and hybrid battery feasibility analysis across Indian cities.
- Commercial and industrial rooftop sizing, inverter DC:AC checks, and 25-year LCOE appraisal.
- Solar engineering education and irradiance transposition inspection.

---

## 3. Key Features

- **Spencer / NOAA Solar Tracking**: Computes topocentric solar zenith, elevation, and True North azimuth across every hour of the year.
- **Hay-Davies POA Transposition with ASHRAE IAM**: Separates diffuse irradiance into circumsolar and isotropic sky components with eccentricity-corrected $I_0 = 1361 \cdot (1 + 0.033 \cdot \cos(2\pi n / 365))$ and front-glass incidence reflection ($b_0 = 0.05$).
- **Faiman Cell Thermal Model (IEC 61853)**: Estimates $T_{\text{cell}}$ with open-rack parameters ($U_0 = 25.0$, $U_1 = 6.84$) and height-corrected wind cooling ($v_{\text{roof}} = \max(0.2, 0.76 \cdot v_{10\text{m}})$).
- **Three.js 3D Terrace Studio (Visual Layout Only)**: Interactive 3D flat-terrace model with boundary parapet walls, North-West mumty room, overhead water tank, and elevated modules. Supports mouse orbit/zoom on desktop as well as touch-drag orbit and a dedicated camera preset bar on mobile viewports. Scrubbing time of day and season displays dynamic visual shadows for layout inspection; these 3D obstacle shadows are not subtracted from the 8,760-hour electrical yield calculation.
- **Mobile-Responsive Dashboard**: Adaptive layout for phone viewports (`375px+`) with a dedicated Quick Benchmark Preset selector, overflow-safe hourly/monthly charts, and non-colliding 3D HUD controls.
- **36 State/UT FY 2025-26 Unit-Slab Billing Engine**: Bundled and fetchable tariff database (`india-tariffs.json`) covering all 36 Indian States and Union Territories. For residential grid-tied Indian sites, applies 1:1 monthly import/export unit offset, bills remaining net grid import through state domestic telescopic/flat unit slabs, adds fixed charges and electricity duty, and credits surplus exported units at the state export/APPC rate. Commercial and non-India locations fall back to flat tariffs.
- **PM Surya Ghar Subsidy Toggle**: Optional residential grid-tied CFA deduction (`₹30,000` for 1 kW, `₹60,000` for 2 kW, capped at `₹78,000` for $\ge 3\text{ kW}$) applied to Year 0 CAPEX, payback period, and LCOE.
- **CEA Version 22.0 Grid Carbon Offset**: Calculates annual avoided $\text{CO}_2$ using the CEA FY 2025-26 weighted average India grid emission factor of **0.675 kg $\text{CO}_2$/kWh**.
- **Verified FY 2025-26 Benchmark Presets (6 Presets, Default: Chennai)**:
  - **Chennai, Tamil Nadu (TNPDCL / TNERC, Default)**: 6.6 kW + 10 kWh LiFePO4 battery (₹4,79,000 indicative turnkey BOM CAPEX). FY 2025-26 bi-monthly LT-IA slabs converted to monthly equivalents (₹4.95 to ₹11.55/kWh, 0% domestic ED); ₹3.61/kWh generic feed-in credit.
  - **Bengaluru, Karnataka (BESCOM / KERC)**: 6.6 kW + 10 kWh LiFePO4 battery (₹4,79,000 turnkey BOM CAPEX). FY 2025-26 LT-1/LT-2 flat domestic rate ₹5.80/kWh + ₹145/kW/month fixed + 9% Electricity Duty; ₹3.89/kWh non-subsidized export credit (₹1.96 to ₹2.58/kWh for PM Surya Ghar subsidized tiers).
  - **Mumbai, Maharashtra (MSEDCL / MERC)**: 50 kW commercial rooftop. FY 2025-26 LT-II(A) commercial base ₹5.55 to ₹6.55/kWh + ~₹2.10/kWh wheeling before 21% Electricity Duty & FAC (domestic LT-I(B) slabs ₹5.74 to ₹19.15/kWh incl. wheeling + 16% ED); ~₹2.82/kWh net-metering surplus buyback.
  - **Jaipur, Rajasthan (JVVNL / RERC)**: 3.5 kW + 15 kWh standalone off-grid preset (avoided diesel benchmark ₹22.00/kWh). FY 2025-26 domestic slabs ₹4.75 to ₹7.50/kWh (+ ₹0.40/kWh duty + ₹0.70 to ₹1.00/kWh regulatory surcharge); ~₹3.26/kWh net-metering surplus credit.
  - **New Delhi, Delhi NCT (BSES Rajdhani/Yamuna & TPDDL / DERC)**: 5.2 kW urban flat terrace. FY 2025-26 domestic slabs ₹3.00 to ₹8.00/kWh (+ 5% ED, 8% surcharge, variable PPAC; 0 to 200u free opt-in subsidy); ₹3.00 to ₹4.00/kWh DERC APPC surplus credit.
  - **Ahmedabad, Gujarat (UGVCL / GERC)**: 25 kW three-phase industrial/commercial rooftop. FY 2025-26 Non-RGP commercial base ₹4.35 to ₹4.65/kWh before FPPPA & 20% ED (domestic RGP slabs ₹2.65 to ₹4.90/kWh + 15% urban ED); ₹2.25/kWh residential surplus credit.
- **Battery Storage Dispatch (BESS)**: Hourly energy-conserving dispatch supporting grid-tied self-consumption and standalone off-grid microgrid loss-of-power-supply probability (LPSP).
- **8,760-Hour Profile Scrubber & BOM Schedule**: Inspect hourly irradiance, cell temperature, SoC, and equipment bill of materials.

---

## 4. System Architecture & Physics

```mermaid
flowchart TD
    subgraph GeoWeather ["Geographical & Meteorological Ingestion"]
        Map["Leaflet GPS Pinpoint &amp; Nominatim Search"]
        API["Open-Meteo Archive / Forecast API<br/>(Hourly GHI, DNI, DHI, Wind, Temp)"]
    end

    subgraph PhysicsCore ["Computational Solar Physics Engine (src/lib/)"]
        SolarPos["Spencer / NOAA Solar Angles<br/>(Zenith, Elevation &amp; Azimuth)"]
        HayDavies["Hay-Davies POA + ASHRAE IAM<br/>(Eccentricity-Corrected I_0 &amp; b0=0.05)"]
        Faiman["Faiman Cell Thermal Model (IEC 61853)<br/>(U0=25.0, U1=6.84, v_roof=0.76*v_10m)"]
        Derate["PV DC Derating &amp; Inverter Curve<br/>(Part-Load Efficiency &amp; AC Clipping)"]
        Battery["BESS Storage Dispatch Engine<br/>(Charge, Discharge &amp; Grid/Off-Grid)"]
        Finance["36-State FY 2025-26 Financial Solver<br/>(Unit Slabs, PM Surya Ghar &amp; LCOE)"]
    end

    subgraph UI ["User Interface &amp; 3D Studio (src/components/)"]
        Scene3D["Three.js 3D Terrace Studio<br/>(Visual Shadow Inspection Only)"]
        Overview["Overview Dashboard (Yield, CO2, Savings)"]
        Hourly["8,760 Hourly Scrubber"]
        Financials["25-Year Cumulative Cash Flow"]
    end

    Map --> API
    API --> SolarPos
    SolarPos --> HayDavies
    HayDavies --> Faiman
    Faiman --> Derate
    Derate --> Battery
    Battery --> Finance

    SolarPos --> Scene3D
    Derate --> Overview
    Derate --> Hourly
    Finance --> Financials
```

### Mathematical Formulations

#### 1. Plane of Array (POA) Irradiance (Hay-Davies Model + ASHRAE IAM)
Calculates total irradiance striking a tilted array by combining IAM-attenuated beam, Hay-Davies sky diffuse (circumsolar and isotropic), and ground-reflected albedo components:

$$
POA = I_{\text{beam}} + I_{\text{diffuse}} + I_{\text{ground}}
$$

$$
I_{\text{beam}} = DNI \cdot \max(0, \cos\theta) \cdot IAM(\theta)
$$

```math
IAM(\theta) = \begin{cases} \max\left(0,\, 1 - b_0 \left(\frac{1}{\max(0.01, \cos\theta)} - 1\right)\right), & \theta < 80^\circ \\ IAM(80^\circ) \cdot \frac{90^\circ - \theta}{10^\circ}, & 80^\circ \le \theta < 90^\circ \\ 0, & \theta \ge 90^\circ \end{cases}
```

$$
I_{\text{diffuse}} = DHI \cdot \left[ A_i \frac{\cos\theta}{\max(0.087, \cos\theta_z)} + (1 - A_i) \left(\frac{1 + \cos\beta}{2}\right) \right]
$$

$$
A_i = \text{clamp}\left(\frac{DNI}{I_0}, 0, 1\right), \quad I_0 = 1361 \cdot \left(1 + 0.033 \cdot \cos\left(\frac{2\pi n}{365}\right)\right)
$$

$$
I_{\text{ground}} = GHI \cdot \rho \cdot \left(\frac{1 - \cos\beta}{2}\right)
$$

Where $\theta$ is Angle of Incidence (AOI), $\theta_z$ is solar zenith angle, $\beta$ is panel tilt, $b_0 = 0.05$ is the ASHRAE incidence coefficient, $n$ is day of year, and $\rho = 0.20$ is ground albedo.

#### 2. Operating Cell Temperature (Faiman Model, IEC 61853)
Estimates PV cell temperature from ambient air temperature, POA irradiance, and height-adjusted rooftop wind cooling ($v_{\text{roof}} = \max(0.2, 0.76 \cdot v_{10\text{m}})$):

$$
T_{\text{cell}} = T_{\text{amb}} + \frac{POA}{U_0 + U_1 \cdot v_{\text{roof}}}
$$

With standard open-rack coefficients $U_0 = 25.0\text{ W/m}^2\text{K}$ and $U_1 = 6.84\text{ W/m}^2\text{K/(m/s)}$ (for $POA > 1\text{ W/m}^2$; otherwise $T_{\text{cell}} = T_{\text{amb}}$). These coefficients calibrate to $45.0^\circ\text{C}$ NOCT at $800\text{ W/m}^2$, $20^\circ\text{C}$ ambient, and $1.316\text{ m/s}$ 10m wind.

#### 3. PV DC Power, Part-Load Inverter Efficiency & AC Clipping
Computes DC output using nameplate capacity ($P_{\text{rated}}$), cell temperature power coefficient ($\gamma = \text{tempCoefficientPmax}/100$, default $-0.35\%/^\circ\text{C}$), and system loss factor ($\eta_{\text{derate}} = 1 - \text{losses}/100$):

$$
P_{\text{dc}} = P_{\text{rated}} \cdot \left(\frac{POA}{1000}\right) \cdot \left[1 + \gamma \cdot (T_{\text{cell}} - 25^\circ\text{C})\right] \cdot \eta_{\text{derate}}
$$

AC output applies a smooth part-load efficiency curve above $0.5\%$ inverter load ratio ($\text{LR} = P_{\text{dc}} / P_{\text{inv}}$) and clips at inverter capacity $P_{\text{inv}}$:

$$
P_{\text{ac}} = \min\left(P_{\text{inv}},\, P_{\text{dc}} \cdot \eta_{\text{inv,max}} \cdot \left(1 - e^{-22 \cdot \text{LR}}\right) \cdot \left(1 - 0.015 \cdot \max(0, \text{LR} - 0.5)\right)\right)
$$

#### 4. Levelized Cost of Energy (LCOE) & PM Surya Ghar Subsidy
Evaluates 25-year lifetime cost per kWh ($₹/\text{kWh}$) using Year 0 net CAPEX ($\text{CAPEX}_{\text{net}} = \max(0, \text{systemCostInr} - \text{CFA}_{\text{PM Surya Ghar}})$), 3%/yr escalating O&M ($₹500/\text{kW/yr}$ base), Year 12 inverter replacement ($₹10,000/\text{kW}$), optional Year 10 battery replacement ($₹18,000/\text{kWh}$), PV degradation, and discount rate $r = 6\%$:

$$
\text{LCOE} = \frac{\text{CAPEX}_{\text{net}} + \displaystyle\sum_{t=1}^{25} \frac{\text{OPEX}_t + C_{\text{replace},t}}{(1 + r)^t}}{\displaystyle\sum_{t=1}^{25} \frac{E_t}{(1 + r)^t}}
$$

Optional PM Surya Ghar CFA for residential grid-tied systems deducts ₹30,000 (1 kW), ₹60,000 (2 kW), or ₹78,000 ($\ge 3\text{ kW}$ cap). Annual avoided $\text{CO}_2$ uses **0.675 kg $\text{CO}_2$/kWh** (CEA Version 22.0, FY 2025-26 weighted average).

---

## 5. Technology Stack

- **TypeScript 5.4**: Type contracts for solar vectors, tariff schedules, and financial outputs.
- **React 18.3**: Component UI and simulation state orchestration.
- **Three.js (r165)**: Hardware-accelerated 3D terrace scene and soft shadow mapping.
- **Tailwind CSS 3.4**: Utility-first styling and responsive layout.
- **Vite 7.3**: Frontend development server and production bundler (`vite ^7.3.8`).
- **Leaflet & OpenStreetMap Nominatim**: Interactive GPS map picker and location search.
- **Vercel Analytics**: Production telemetry.

---

## 6. Repository Structure

```text
Solar-Power-System-Simulator/
├── .github/
│   └── workflows/
│       └── fy-tariff-check.yml                       # Quarterly Indian FY tariff & CEA portal check
├── public/
│   └── india-tariffs.json                            # Runtime-fetchable 36 State/UT FY 2025-26 tariffs
├── index.html                                        # HTML5 entrypoint and root container
├── package.json                                      # Project dependencies & scripts
├── package-lock.json                                 # Locked dependency graph
├── tsconfig.json                                     # TypeScript compiler configuration
├── tsconfig.node.json                                # Node/Vite TypeScript configuration
├── vite.config.ts                                    # Vite 7.3 bundler configuration
├── tailwind.config.js                                # Tailwind CSS configuration
├── postcss.config.js                                 # PostCSS configuration
├── vercel.json                                       # Vercel deployment routing & headers
├── LICENSE                                           # MIT License
├── README.md                                         # Project documentation
│
└── src/
    ├── App.tsx                                       # Main application layout & simulation loop
    ├── main.tsx                                      # React DOM root & Vercel Analytics
    ├── index.css                                     # Global styles & Tailwind imports
    │
    ├── components/                                   # UI & Visualization Components
    │   ├── Navbar.tsx                                # Top bar, preset selector, JSON export
    │   ├── ConfigPanel.tsx                           # Location, PV, battery & tariff controls
    │   ├── ThreeSolarScene.tsx                       # Three.js 3D terrace visual shadow studio
    │   ├── OverviewTab.tsx                           # Key yield, PR, savings & CO2 metrics
    │   ├── MonthlyYieldTab.tsx                       # Monthly generation, load & bill savings
    │   ├── HourlySimulationTab.tsx                   # 8,760-hour scrubber & profile inspector
    │   ├── FinancialsTab.tsx                         # 25-year cash flow, LCOE & tariff breakdown
    │   ├── SystemSpecsTab.tsx                        # DC:AC ratio, terrace area & BOM schedule
    │   ├── MapPickerModal.tsx                        # Leaflet GPS rooftop locator modal
    │   └── EducationModal.tsx                        # Physics & tariff formula reference modal
    │
    ├── data/
    │   └── india-tariffs.json                        # Bundled fallback copy of 36 State/UT tariffs
    │
    ├── lib/                                          # Physics, Storage & Financial Engines
    │   ├── solar-engine.ts                           # Spencer/NOAA angles, Hay-Davies POA, Faiman temp
    │   ├── battery-engine.ts                         # Hourly BESS & off-grid dispatch
    │   ├── india-tariffs.ts                          # 36 State/UT slab billing & PM Surya Ghar CFA
    │   ├── financial-engine.ts                       # Net-metering, LCOE, cash flow & CEA CO2
    │   ├── weather-api.ts                            # Open-Meteo archive/forecast client & synthetic
    │   ├── mock-presets.ts                           # 6 Indian city benchmark presets (Chennai default)
    │   └── simulator.ts                              # Annual simulation orchestrator
    │
    ├── test/
    │   └── verify-physics.ts                         # Physics, tariff & financial verification suite
    │
    └── types/
        └── solar.ts                                  # TypeScript interfaces for configs & results
```

---

## 7. Hardware Requirements

Solar Grid executes in the browser using standard WebGL rendering. Any desktop or laptop with a WebGL-capable GPU runs the 3D scene and 8,760-hour simulation locally.

---

## 8. Software Requirements

- **Node.js**: Node.js 18.x, 20.x, or later with `npm`.
- **Browser**: Modern WebGL-capable browser (Chrome, Firefox, Safari, Edge).

---

## 9. Installation and Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/Hitesh070/Solar-Power-System-Simulator.git
   cd Solar-Power-System-Simulator
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the Vite development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

4. Build for production:
   ```bash
   npm run build
   ```

---

## 10. Usage Instructions

1. **Location, GPS & Preset Selection**: Starts in Chennai, Tamil Nadu by default; choose any of the 6 Indian benchmark presets from the top bar, search an address via Nominatim, click **GPS / Locate Me** for high-accuracy browser geolocation (`±m` accuracy indicator), or drop a pin in the Leaflet map modal.
2. **PV & Storage Sizing**: Adjust DC capacity, panel tilt, azimuth, losses, inverter size, and optional LiFePO4 battery capacity in the left configuration panel.
3. **Tariff & Subsidy Controls**: Use Indian state slab billing (`india-slab` for residential grid-tied Indian sites) or flat rates, and toggle optional **PM Surya Ghar CFA** (`₹30k` / `₹60k` / `₹78k` cap) to inspect net CAPEX, payback, and LCOE.
4. **3D Terrace Visual Inspection**: Open the 3D Studio tab, scrub **Time of Day** (`00:00` to `23:54`), pick a **Season** (solstices or equinoxes), switch camera presets (`Isometric`, `Rooftop (Top)`, `Front Elevation`, `Sun Follow` — or `Iso` / `Top` / `Front` / `Sun` on mobile), and mouse-orbit/zoom or touch-drag to inspect visual shadows from the parapet walls, mumty room, and overhead water tank. Visual 3D shadows do not alter the 8,760-hour electrical yield numbers.
5. **Run Verification Suite**:
   ```bash
   npm test
   ```

---

## 11. System Workflow

```mermaid
flowchart TD
    Start(["User Selects City / Preset &amp; PV Config"]) --> FetchWeather["Fetch Open-Meteo 8,760h Archive (or Forecast / Synthetic)"]
    FetchWeather --> RunAngles["Compute Spencer / NOAA Solar Zenith &amp; Azimuth"]
    RunAngles --> TransposePOA["Apply Hay-Davies POA + ASHRAE IAM (b0=0.05, I0=1361*e0)"]
    TransposePOA --> ComputeCellTemp["Compute T_cell via Faiman Model (IEC 61853)"]
    ComputeCellTemp --> ApplyDerating["Compute DC Derating, Part-Load Inverter Efficiency &amp; AC Clipping"]
    ApplyDerating --> DispatchBattery{"Battery BESS Enabled?"}

    DispatchBattery -- Yes --> SimBattery["Run Hourly BESS Charge / Discharge Dispatch"]
    DispatchBattery -- No --> NetMeter["Direct Grid Import / Export Balance"]

    SimBattery --> NetMeter
    NetMeter --> CalculateFinance["Run 36-State FY 2025-26 Slab Billing, PM Surya Ghar &amp; 25-Yr LCOE"]
    CalculateFinance --> RenderUI["Update Overview, Monthly, Hourly &amp; Financial Views"]

    RunAngles -. Visual Layout Only (Not Subtracted from Yield) .-> Scene3D["Three.js 3D Terrace Studio (Parapet, Mumty, Tank Shadows)"]
```

---

## 12. API & Automation Documentation

### Open-Meteo Solar Data Ingestion (`src/lib/weather-api.ts`)
Solar Grid fetches hourly meteorological data in three stages:
1. **Primary (Historical 8,760h Archive)**:
   - **Endpoint**: `https://archive-api.open-meteo.com/v1/archive`
   - **Parameters**: `latitude`, `longitude`, `start_date=2023-01-01`, `end_date=2023-12-31`, `hourly=temperature_2m,wind_speed_10m,direct_normal_irradiance,diffuse_radiation,shortwave_radiation`, `wind_speed_unit=ms`, `timeformat=unixtime`, `timezone=auto`
   - **Handling**: 18-second abort timeout; in-flight request deduplication and in-memory cache keyed by coordinates rounded to 3 decimal places. Backward-averaged irradiance timestamps are shifted to hour midpoint (`unixEnd - 1800s`) before solar angle evaluation.
2. **Secondary Fallback (14-Day Forecast API)**:
   - **Endpoint**: `https://api.open-meteo.com/v1/forecast`
   - **Parameters**: `latitude`, `longitude`, `hourly=temperature_2m,wind_speed_10m,direct_normal_irradiance,diffuse_radiation,shortwave_radiation`, `wind_speed_unit=ms`, `timeformat=unixtime`, `timezone=auto`, `past_days=7`, `forecast_days=7`
3. **Offline Fallback (Synthetic 8,760h Generator)**:
   - `generateSyntheticYearlyWeather(lat, lon)` generates a 365-day hourly profile using longitude-corrected solar time, clear-sky attenuation, and June–September Indian monsoon cloud seasonality.

### Quarterly Indian FY Tariff & Policy Check (`.github/workflows/fy-tariff-check.yml`)
- Runs automatically on **Apr 15, Jul 15, Oct 15, and Jan 15** (plus manual `workflow_dispatch`).
- Compares `financialYear` in `public/india-tariffs.json` against the current Indian fiscal year (April to March) and probes CEA, MNRE, and CERC portals, opening or updating a GitHub issue whenever a new fiscal year rollover or policy update requires review.

---

## 13. Verification & Benchmarks

Run `npm test` (`vite-node src/test/verify-physics.ts`) to execute the automated verification suite:
- **Solar Position**: Compares `calculateSolarAngles` at Golden, Colorado (`2003-10-17T19:30:30Z`) against Reda & Andreas (2004) NREL SPA reference values within $\pm 0.4^\circ$ zenith and $\pm 0.5^\circ$ azimuth, plus Bengaluru summer solstice elevation ($78^\circ$ to $82^\circ$).
- **Hay-Davies POA & ASHRAE IAM**: Verifies beam, diffuse, ground albedo, and IAM transmission bounds.
- **Faiman Cell Thermal Model**: Verifies calibration to $45.0^\circ\text{C}$ NOCT at $800\text{ W/m}^2$, $20^\circ\text{C}$ ambient, and $1.316\text{ m/s}$ 10m wind.
- **Inverter Clipping & Energy Conservation**: Validates AC power limits and hourly energy conservation across load, battery charge/discharge, and grid exchange.
- **Off-Grid vs Zero-Export & Financial Edge Cases**: Checks unmet-load tracking in off-grid mode, >25-year payback detection on overpriced systems, and 8,760-hour synthetic Bengaluru specific yield ($1,200$ to $2,000\text{ kWh/kWp/yr}$).
- **36-State FY 2025-26 Tariffs & CEA Factor**: Validates schema and parity between `src/data/india-tariffs.json` and `public/india-tariffs.json`, domestic slab billing math, PM Surya Ghar CFA tiers (`₹30k`/`₹60k`/`₹78k`), `0.675 kg CO2/kWh`, and non-India flat fallback.

---

## 14. Configuration

Simulation inputs follow the `PVSystemConfig` contract in `src/types/solar.ts`. The default preset loaded at startup (`chennai-residential` in `src/lib/mock-presets.ts`, Chennai, Tamil Nadu) uses:

```typescript
// Default PVSystemConfig values (Chennai 6.6 kW + 10 kWh Battery preset)
const defaultConfig: PVSystemConfig = {
  systemCapacityKw: 6.6,
  panelTiltDeg: 13,
  panelAzimuthDeg: 180, // True South
  panelEfficiencyPercent: 21.2,
  tempCoefficientPmax: -0.35, // -0.35%/°C
  systemLossesPercent: 14,
  inverterCapacityKw: 5.0,
  inverterEfficiencyPercent: 97.8,
  hasBattery: true,
  batteryCapacityKwh: 10.0,
  batteryMaxPowerKw: 5.0,
  batteryRoundTripEfficiency: 0.90,
  batteryMinSocPercent: 15,
  dailyConsumptionKwh: 22,
  loadProfileType: 'residential',
  isOffGrid: false,
  tariffMode: 'india-slab',
  stateCode: 'TN',
  gridElectricityRateInr: 11.55,
  feedInTariffInr: 3.61,
  systemCostInr: 479000,
  annualDegradationPercent: 0.5,
};
```

Optional fields on `PVSystemConfig` include `applyPmSuryaGharSubsidy` (residential grid-tied CFA toggle) and `offGridDieselRateInr` (editable diesel baseline when `isOffGrid` is enabled). Editing `feedInTariffInr` updates surplus export credit in both `india-slab` and `flat` modes; editing `gridElectricityRateInr` in residential `india-slab` mode switches automatically to `flat`.

---

## 15. Troubleshooting

1. **3D Rooftop Scene Does Not Render**:
   - *Cause*: WebGL acceleration is disabled in the browser.
   - *Fix*: Enable hardware acceleration in browser settings (e.g. `chrome://settings/system`).
2. **Open-Meteo Weather Request Times Out**:
   - *Cause*: Network firewall or rate limit blocks `archive-api.open-meteo.com`.
   - *Fix*: Solar Grid falls back automatically to the 14-day Open-Meteo Forecast API and then to `generateSyntheticYearlyWeather` for any coordinates.
3. **Payback Shows `> 25 Years`**:
   - *Cause*: High turnkey CAPEX relative to annual generation, low retail slab rate, or oversized off-grid battery bank.
   - *Fix*: Check CAPEX, toggle PM Surya Ghar CFA if eligible for a residential grid-tied system, or verify the selected state tariff and daily consumption.

---

## 16. Future Improvements

- [ ] **Bifacial PV Albedo Gain**: Model rear-side irradiance gain from high-albedo white terrace coatings.
- [ ] **Sub-Array Shading Loss Coupling**: Export Three.js raycast obstruction masks into hourly beam attenuation.
- [ ] **Smart EV Charging Dispatch**: Synchronize residential EV load schedules with midday PV surplus.

---

## 17. Contributing

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/bifacial-gain`.
3. Commit your changes: `git commit -m "feat: add bifacial rear albedo calculation"`.
4. Push to your branch: `git push origin feature/bifacial-gain`.
5. Open a Pull Request.

---

## 18. License

This project is licensed under the [MIT License](LICENSE).

---

## 19. Acknowledgements and References

- **Spencer (1971) & NOAA Solar Position Equations**, validated against **Reda & Andreas (2004), NREL Solar Position Algorithm (SPA)**.
- **Hay & Davies (1980)** anisotropic sky diffuse transposition model and **ASHRAE** Incidence Angle Modifier ($b_0 = 0.05$).
- **Faiman (2008) / IEC 61853** PV module operating temperature model ($U_0 = 25.0$, $U_1 = 6.84$).
- **Central Electricity Authority (CEA) of India** $\text{CO}_2$ Baseline Database Version 22.0 (`0.675 kg CO2/kWh`, FY 2025-26 weighted average).
- **State Electricity Regulatory Commissions (SERCs / JERCs)** and **MNRE PM Surya Ghar: Muft Bijli Yojana** tariff and subsidy schedules for FY 2025-26.
- **Open-Meteo** for global open-access hourly solar radiation and weather APIs.

---

## 20. Author / Project Maintainer

- **Developer**: Hitesh V S
- **GitHub**: [@Hitesh070](https://github.com/Hitesh070)
