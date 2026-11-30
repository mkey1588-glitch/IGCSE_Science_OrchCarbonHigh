# Teacher Run Sheet — `SYN-C3`: Conservatory Desalination & Heat-Recovery Trade-Off

- **Curriculum Links**: **Biology (`B06` · 0610 6.1–6.2 / 0654 B6.1–B6.2)** Photosynthesis Rate vs Temperature · **Chemistry (`C10` · 0620 10.1 / 0654 C10)** Salt Separation by Distillation · **Physics (`P05` · 0625 2.2–2.3 / 0654 P2.2–P2.3)** Thermal Energy Allocation & Steady-State Temperature
- **Model Version**: `SYN-C3-v1.1` *(historical `SYN-C3-v1.0` snapshots retain their original tag and values; `v1.1` documents gross vs internal condenser heat recovery explicitly)*
- **Teacher Science Review Status**: **Pending Classroom Teacher Sign-Off** *(required alongside PR #1, PR #2, and production release checks before running a scored classroom pilot)*

---

## 1. Documented Thermal & Salt Balances, Simplifications & Valid Ranges

### A. Single-Stage Vacuum Still Heat Demand (`65.0 °C` boil, `72 L/h = 0.0200 kg/s` distillate, `144 L/h = 0.0400 kg/s` estuary feed at `8.0 °C`)
- **Evaporative latent heat** ($h_{fg} = 2{,}345\text{ kJ/kg}$): $0.0200 \times 2{,}345 = \mathbf{46.90\text{ kW}}$
- **Sensible feed preheating** ($8.0\,^\circ\text{C} \to 65.0\,^\circ\text{C}$, $\Delta T = 57\text{ K}$, $c_p = 4.184\text{ kJ/(kg}\cdot\text{K)}$): $0.0400 \times 4.184 \times 57 = \mathbf{9.53\text{ kW}}$
- **Vessel & piping thermal losses**: $\mathbf{1.57\text{ kW}}$
- **Total gross distiller duty**: $46.90 + 9.53 + 1.57 = \mathbf{58.00\text{ kW}}$
- **Internal vapour-condenser heat recovery** *(separate from the 50.0 kW CHP stream: latent heat recovered inside the vacuum condenser to preheat incoming brackish feed)*: $\mathbf{16.00\text{ kW}}$
- **Net external thermal demand** ($58.00 - 16.00$): $\mathbf{42.00\text{ kW}}$ supplied by CHP heat + electric trim boiler.

### B. Conserved `50.0 kW` CHP Waste-Heat Split & Glasshouse Response (`P05` → `B06`)
- $Q_{\text{canopy}} = 50.0 \times (\text{share}/100)\text{ kW}$; $\quad Q_{\text{desal,rec}} = \min(42.0,\, 50.0 - Q_{\text{canopy}})\text{ kW}$; $\quad Q_{\text{vent}} = \max(0,\, 50.0 - Q_{\text{canopy}} - 42.0)\text{ kW}$
- Exact CHP conservation: $Q_{\text{canopy}} + Q_{\text{desal,rec}} + Q_{\text{vent}} \equiv \mathbf{50.0\text{ kW}}$
- Electric trim boiler duty: $Q_{\text{ext}} = 42.0 - Q_{\text{desal,rec}}\text{ kW}$ *(holds net distiller input at $42.0\text{ kW}$ and gross still duty at $58.0\text{ kW}$)*
- Measured canopy temperature (fixed $8.0\,^\circ\text{C}$ ambient, $UA = 2.0\text{ kW/}^\circ\text{C}$): $T_{\text{canopy}} = 8.0 + Q_{\text{canopy}}/2.0\,^\circ\text{C}$

### C. Salt Mass Balance (`C10`, `50%` Water Recovery, `99.0%` Non-Volatile NaCl Rejection)
- $S_{\text{product}} = S_{\text{feed}} \times (1 - 0.990) = 0.010\, S_{\text{feed}}$; $\quad S_{\text{brine}} = 2\,S_{\text{feed}} - S_{\text{product}}$ (conserves $144\,S_{\text{feed}} = 72\,S_{\text{product}} + 72\,S_{\text{brine}}$).
- Across the valid feed range (`4–24 g/L`), `4 g/L` → `0.04 g/L`, **`12 g/L` reference example → `0.12 g/L`**, `24 g/L` → `0.24 g/L` (all within the **`≤ 0.50 g/L` scenario potable irrigation target**).
- *Why product salinity stays constant when only heat share changes*: vapour–liquid boiling separates water molecules from non-volatile $\text{Na}^+/\text{Cl}^-$ ions at fixed `65 °C` / `72 L/h` regardless of whether net `42.0 kW` comes from CHP heat or electric heating.
- **Simplifications & Valid Ranges**: steady-state lumped glasshouse thermal balance, constant $UA = 2.0\text{ kW/}^\circ\text{C}$, `canopyHeatSharePct ∈ [0, 100]%`, `lampDistCm ∈ [10, 40] cm`, `co2Pct ∈ [0.04, 0.18]%`, `feedSalinityGL ∈ [4, 24] g/L`.

---

## 2. Controlled Reference Pair (Hold `d = 15 cm`, `CO₂ = 0.14%`, `Feed = 12 g/L` Fixed)

| Trial | Canopy Share | Canopy Temp | Crop Rate (`B06`) | CHP Split (Canopy / Desal) | Electric Boiler | Distillate Salinity (`C10`) |
| --- | --- | --- | --- | --- | --- | --- |
| **Trial A (Cold Baseline)** | `20%` | `13.0 °C` | `12.2 /min` *(below ≥42.0)* | `10.0 / 40.0 kW` | `2.0 kW` | `0.12 g/L` *(12 g/L ref, 72 L/h)* |
| **Trial B (Balanced)** | `60%` | `23.0 °C` | `48.8 /min` *(target met ✓)* | `30.0 / 20.0 kW` | `22.0 kW` *(≤ 28.0 kW ✓)* | `0.12 g/L` *(12 g/L ref, 72 L/h)* |
| **Alt Peak Yield** | `80%` | `28.0 °C` | `58.0 /min` *(enzyme peak)* | `40.0 / 10.0 kW` | `32.0 kW` *(high load)* | `0.12 g/L` *(12 g/L ref, 72 L/h)* |

---

## 3. Automated Mechanical Checks vs Teacher Scientific Reasoning Rubric

- **Mechanically Verified Before XP Award (Automated)**:
  1. Controlled-variable discipline (`d`, `CO₂`, `Feed` equal between Trial A and Trial B; `Canopy Share` varies; ≥ 1 viable trial).
  2. Bound per-row structured citations matching **both** `trialId` (`A` vs `B`) + `trialRevision`, metric, numeric reading, and unit (`+` no swapped-row prose contradiction or reused citation).
  3. Commit-boundary draft-revision concurrency check (`staleDraftConflict` rejects outdated submissions at `+0 XP`).
- **Teacher Scientific Reasoning Rubric (Human-Scored Against Learner's Own Captured Trial A & Trial B Readings, 4 Criteria)**:
  1. **Evidence Synthesis (1 pt)**: Explains the trade-off using the learner's actual captured Trial A & Trial B temperatures, photosynthesis rates, and electrical loads (`kW`).
  2. **P05 Heat Recovery & Internal Condenser Distinction (1 pt)**: Accounts for shifting the `50.0 kW` CHP split toward the canopy raising $T_{\text{canopy}}$ at the cost of higher electric boiler trim power (`42.0 kW` net = `58.0 kW` gross minus `16.0 kW` internal condenser recuperation).
  3. **B06 Enzyme Kinetics (1 pt)**: Explains how warming canopy enzymes from sub-optimal cold toward `23–28 °C` increases `O₂` bubble rate past `≥ 42.0 /min` (avoiding `100%` overheating at `33.0 °C`).
  4. **C10 Separation Mechanism (1 pt)**: Explains why the learner's captured product salinity (`1.0%` of their chosen feed salinity, e.g. `0.04 / 0.12 / 0.24 g/L` vs `≤ 0.50 g/L` irrigation limit) stays invariant when only CHP heat share changes.
