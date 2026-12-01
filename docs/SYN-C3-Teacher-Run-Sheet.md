# Teacher Run Sheet — `SYN-C3`: Conservatory Desalination & Heat-Recovery Trade-Off

- **Curriculum Links**: **Biology (`B06` · 0610 6.1–6.2 / 0654 B6.1–B6.2)** Photosynthesis Rate vs Temperature · **Chemistry (`C10` · 0620 10.1 / 0654 C10)** Salt Separation by Distillation · **Physics (`P05` · 0625 2.2–2.3 / 0654 P2.2–P2.3)** Thermal Energy Allocation & Steady-State Temperature
- **Model Version**: `SYN-C3-v2.0` *(historical `SYN-C3-v1.0` / `SYN-C3-v1.1` accepted snapshots retain their original tags and XP intact)*
- **Teacher Science Review Status**: **Pending Classroom Teacher Sign-Off** *(required alongside PR #1, PR #2, and production release checks before running a scored classroom pilot)*

---

## 1. Documented Thermal & Salt Balances, Simplifications & Valid Ranges

### A. Single-Stage Vacuum Still Sources & Sinks (`65.0 °C` boil, `72 L/h = 0.0200 kg/s` distillate, `144 L/h = 0.0400 kg/s` estuary feed at `8.0 °C`)
- **Sensible feed heating (`8.0 °C → 65.0 °C`, $\Delta T = 57.0\text{ K}$, $c_p = 4.184\text{ kJ/(kg}\cdot\text{K)}$)**: $0.0400 \times 4.184 \times 57.0 = \mathbf{9.54\text{ kW}}$ maximum sensible capacity.
  - **Sink 1a — Internal condenser feed preheater (`8.0 °C → 55.8 °C`, $9.2\text{ K}$ pinch approach below `65.0 °C` vapour)**: $0.0400 \times 4.184 \times (55.8 - 8.0) = \mathbf{8.00\text{ kW}}$ ($< 9.54\text{ kW}$ physical upper bound).
  - **Sink 1b — Final sensible trim inside evaporator (`55.8 °C → 65.0 °C`)**: $9.54 - 8.00 = \mathbf{1.54\text{ kW}}$.
- **Evaporative latent heat ($h_{fg} = 2{,}345\text{ kJ/kg}$ at `65.0 °C`)**: $0.0200 \times 2{,}345 = \mathbf{46.90\text{ kW}}$.
- **Vessel & piping jacket thermal losses**: $\mathbf{1.56\text{ kW}}$.
- **Total gross distiller duty**: $9.54 + 46.90 + 1.56 = \mathbf{58.00\text{ kW}}$.
- **Condenser latent-heat partition (`46.90 kW` released by condensing `72 L/h` vapour at `65.0 °C`)**:
  - **Recovered into feed preheater coil**: $\mathbf{8.00\text{ kW}}$ (`8.0 → 55.8 °C`).
  - **Rejected to estuary cooling-water loop**: $46.90 - 8.00 = \mathbf{38.90\text{ kW}}$ ($8.00 + 38.90 = 46.90\text{ kW}$).
- **Net external thermal demand** ($58.00 - 8.00 = 1.54 + 46.90 + 1.56$): $\mathbf{50.00\text{ kW}}$ supplied by CHP heat + electric trim boiler (above the $58.00 - 9.54 = 48.46\text{ kW}$ ideal preheat limit).

### B. Conserved `50.0 kW` CHP Waste-Heat Split & Substation Trim Limit (`P05` → `B06`)
- $Q_{\text{canopy}} = 50.0 \times (\text{share}/100)\text{ kW}$; $\quad Q_{\text{desal,rec}} = \min(50.0,\, 50.0 - Q_{\text{canopy}}) = 50.0 - Q_{\text{canopy}}\text{ kW}$; $\quad Q_{\text{vent}} = \mathbf{0.0\text{ kW}}$
- Exact CHP conservation: $Q_{\text{canopy}} + Q_{\text{desal,rec}} + Q_{\text{vent}} \equiv \mathbf{50.0\text{ kW}}$
- Electric trim boiler duty: $Q_{\text{ext}} = 50.0 - Q_{\text{desal,rec}} = Q_{\text{canopy}}\text{ kW}$ *(so $Q_{\text{desal,rec}} + Q_{\text{ext}} = 50.0\text{ kW}$ net, plus $8.0\text{ kW}$ internal condenser preheat $= 58.0\text{ kW}$ gross)*
- **Continuous Balanced Trim-Boiler Budget (`≤ 35.0 kW`)**: Conservatory substation continuous limit is `35.0 kW`; **the `60%` (`30.0 kW`) and `70%` (`35.0 kW`) operating points still qualify as Balanced Allocation**, whereas **`80%` (`40.0 kW`) requires high-load Peak Crop Allocation**.
- Measured canopy temperature (fixed $8.0\,^\circ\text{C}$ ambient, $UA = 2.0\text{ kW/}^\circ\text{C}$): $T_{\text{canopy}} = 8.0 + Q_{\text{canopy}}/2.0\,^\circ\text{C}$

### C. Salt Mass Balance (`C10`, `50%` Water Recovery, `99.0%` Non-Volatile NaCl Rejection)
- $S_{\text{product}} = S_{\text{feed}} \times (1 - 0.990) = 0.010\, S_{\text{feed}}$; $\quad S_{\text{brine}} = 2\,S_{\text{feed}} - S_{\text{product}}$ (conserves $144\,S_{\text{feed}} = 72\,S_{\text{product}} + 72\,S_{\text{brine}}$).
- Across the valid feed range (`4–24 g/L`), `4 g/L` → `0.04 g/L`, **`12 g/L` reference example → `0.12 g/L`**, `24 g/L` → `0.24 g/L` (all within the **`≤ 0.50 g/L` scenario potable irrigation target**).
- *Why product salinity stays constant when only heat share changes*: vapour–liquid boiling separates water molecules from non-volatile $\text{Na}^+/\text{Cl}^-$ ions at fixed `65.0 °C` / `72 L/h` regardless of whether net `50.0 kW` comes from CHP heat or electric heating.
- **Simplifications & Valid Ranges**: steady-state lumped glasshouse thermal balance, constant $UA = 2.0\text{ kW/}^\circ\text{C}$, constant $c_p = 4.184\text{ kJ/(kg}\cdot\text{K)}$ & $\rho \approx 1.000\text{ kg/L}$, `canopyHeatSharePct ∈ [0, 100]%`, `lampDistCm ∈ [10, 40] cm`, `co2Pct ∈ [0.04, 0.18]%`, `feedSalinityGL ∈ [4, 24] g/L`.

---

## 2. Controlled Reference Pair (Hold `d = 15 cm`, `CO₂ = 0.14%`, `Feed = 12 g/L` Fixed)

| Trial | Canopy Share | Canopy Temp | Crop Rate (`B06`) | CHP Split (Canopy / Desal) | Electric Boiler (`≤ 35.0 kW` Balanced) | Distillate Salinity (`C10`) |
| --- | --- | --- | --- | --- | --- | --- |
| **Trial A (Cold Baseline)** | `20%` | `13.0 °C` | `12.2 /min` *(below ≥42.0)* | `10.0 / 40.0 kW` | `10.0 kW` | `0.12 g/L` *(12 g/L ref, 72 L/h)* |
| **Trial B (Balanced — qualifies ✓)** | `60%` | `23.0 °C` | `48.8 /min` *(target met ✓)* | `30.0 / 20.0 kW` | `30.0 kW` *(≤ 35.0 kW ✓)* | `0.12 g/L` *(12 g/L ref, 72 L/h)* |
| **Balanced Upper Bound** | `70%` | `25.5 °C` | `55.1 /min` *(target met ✓)* | `35.0 / 15.0 kW` | `35.0 kW` *(≤ 35.0 kW ✓)* | `0.12 g/L` *(12 g/L ref, 72 L/h)* |
| **Alt Peak Yield (High Load)** | `80%` | `28.0 °C` | `58.0 /min` *(enzyme peak)* | `40.0 / 10.0 kW` | `40.0 kW` *(> 35.0 kW high load)* | `0.12 g/L` *(12 g/L ref, 72 L/h)* |
| **Overheated Distractor** | `100%` | `33.0 °C` | `< peak` *(overshoots 28 °C)* | `50.0 / 0.0 kW` | `50.0 kW` *(max load)* | `0.12 g/L` *(12 g/L ref, 72 L/h)* |

---

## 3. Automated Mechanical Checks vs Teacher Scientific Reasoning Rubric

- **Mechanically Verified Before XP Award (Automated)**:
  1. Controlled-variable discipline (`d`, `CO₂`, `Feed` equal between Trial A and Trial B; `Canopy Share` varies; ≥ 1 viable trial).
  2. Bound per-row structured citations matching **both** `trialId` (`A` vs `B`) + `trialRevision`, metric, numeric reading, and unit (`+` deterministic clause/span parser rejecting single- or multi-sentence swaps, wrong metric/unit claims, or reused citations, while accepting valid comparative baseline references).
  3. Commit-boundary draft-revision concurrency check (`staleDraftConflict` rejects outdated submissions at `+0 XP`).
- **Teacher Scientific Reasoning Rubric (Human-Scored Against Learner's Own Captured Trial A & Trial B Readings, 4 Criteria)**:
  1. **Evidence Synthesis (1 pt)**: Explains the trade-off using the learner's actual captured Trial A & Trial B temperatures, photosynthesis rates, and electrical loads (`kW`), distinguishing baseline comparisons cleanly from each trial's own values.
  2. **P05 Heat Recovery & Internal Condenser Distinction (1 pt)**: Traces the `50.0 kW` CHP split and explains why net external still demand is `50.0 kW` (`58.0 kW` gross minus `8.0 kW` internal condenser feed preheating `8.0 → 55.8 °C`, with `38.9 kW` rejected to cooling water; balanced substation boiler limit `≤ 35.0 kW`).
  3. **B06 Enzyme Kinetics (1 pt)**: Explains how warming canopy enzymes from sub-optimal cold toward `23–28 °C` increases `O₂` bubble rate past `≥ 42.0 /min` (avoiding `100%` overheating at `33.0 °C`).
  4. **C10 Separation Mechanism (1 pt)**: Explains why the learner's captured product salinity (`1.0%` of their chosen feed salinity: `0.04 / 0.12 / 0.24 g/L` at `4 / 12 / 24 g/L` vs `≤ 0.50 g/L` scenario irrigation target) stays invariant when only CHP heat share changes.

---

## 4. Unscored Production Rehearsal Checklist (Disposable Profile)

Use this short unscored rehearsal against the production Round 2 build at `https://igcse-science-orchcarbonhigh.vercel.app/` (pinned `main` commit `08fc53b`) before a classroom session. It records **zero learner data** and can be repeated cleanly by any teacher.

### Rehearsal Steps (5–7 Minutes)
1. **Open a Disposable Profile & Enable Educator Mode (`0` Learner Data)**
   - Open `https://igcse-science-orchcarbonhigh.vercel.app/` in an Incognito / Private / disposable browser window so closing the window discards all local storage.
   - Click **`Enter Veridia Harbor`**, then click **`Educator Mode`** in the top HUD (`aria-label="Enable Educator Mode"`). Confirm the HUD starts at **`0 XP`** (`0/13 Crises`) so no learner record or assessed credit is created.
2. **Launch `SYN-C3` & Wire the Three-Science Loom**
   - Press `2` (or click **`[2] Veridia Conservatory`**) and open **`SYNTHESIS CRISIS · Conservatory Desalination & Heat-Recovery Trade-Off`**.
   - Confirm the dialog header displays **`Assessed Evidence Crisis · Caller: Dr. Linnea Vance · Educator Preview (0 Assessed XP)`**.
   - In Phase 1, select **`B06`**, **`C10`**, and **`P05`**, then click **`Engage Coupled 3-Science Synthesis Simulator →`**.
3. **Record the `SYN-C3-v2.0` Controlled Reference Pair (`20%` and `60%`)**
   - Keep **`Investigated Independent Variable`** on **`Canopy Share of Recovered Heat (%)`** and leave the three control sliders fixed at their defaults: **`LED Lamp Distance d (Control) (cm)` = `15 cm`**, **`Glasshouse CO₂ (Control) (%)` = `0.14 %`**, and **`Brackish Feed Salinity (Control) (g/L)` = `12 g/L`**.
   - At default **`20 %`**, click **`Capture Trial A (20%)`** and verify Row A reads:
     `SYN-C3-v2.0 | 20% | 15cm · 0.14% · 12g/L | 13.0 °C | 12.2 /min | 10.0 kW | 0.12 g/L`.
   - Move **`Canopy Share of Recovered Heat (%)`** to **`60 %`** (`ArrowRight` ×4 or drag), click **`Capture Trial B (60%)`**, and verify Row B reads:
     `SYN-C3-v2.0 | 60% | 15cm · 0.14% · 12g/L | 23.0 °C | 48.8 /min | 30.0 kW | 0.12 g/L`
     and the comparison banner reads **`Controlled comparison valid ✓ (all control variables held fixed; live slider changes will not alter captured rows unless replaced).`**.
4. **Negative Check — Mismatched Citation Rejected at `+0 XP`**
   - Under **`Evidence Step 2: Recommendation & Cited Trade-Off`**, choose **`Balanced Allocation (60%–70% canopy heat share)`** in **`Select Operating Recommendation`**.
   - In **`Row A Citation`** (`Trial A rev #1 · 20%`), keep `Crop Photosynthesis Rate` (`/min`), enter the mismatched Trial B value **`48.8`**, and enter **`10.0`** (`kW`) for `External Desal Electrical Input`.
   - In **`Row B Citation`** (`Trial B rev #2 · 60%`), enter **`48.8`** (`/min`) and **`30.0`** (`kW`), and enter a brief trade-off explanation (e.g., `"Trial A gave 12.2 /min at 10.0 kW. Trial B reached 48.8 /min, up from the baseline of 12.2 /min, and required 30.0 kW external power."`).
   - Click **`Validate Evidence (Educator Preview: +0 Assessed XP)`** and confirm Row A switches to **`Row A Needs Attention`** with alert:
     `Evidence submission incomplete (+0 XP): Row A needs attention: Crop Photosynthesis Rate in Trial A (rev #1, 20%) is 12.2 /min, not 48.8 /min.`
5. **Positive Check — Bound Citations & Clean Disposal**
   - Change Row A's `Crop Photosynthesis Rate` value from `48.8` to **`12.2`** (`/min`) and click **`Validate Evidence (Educator Preview: +0 Assessed XP)`**.
   - Confirm both rows display **`Citations Bound ✓`**, the status banner reads **`Educator Mode preview validated (+0 assessed XP awarded; previously earned progress preserved).`**, and the HUD remains at **`0 XP`** (`0/13 Crises`).
   - Close the disposable/Incognito profile window to wipe temporary browser storage and leave a clean slate for the next rehearsal.
6. **Brief Keyboard & Narrow-Screen (`390×844`) Check**
   - **Keyboard**: Confirm `Tab` / `Shift+Tab`, `ArrowLeft` / `ArrowRight` (sliders), `ArrowUp` / `ArrowDown` (dropdown menus), and `Enter` / `Space` operate Loom selection, trial capture, citation entry, and validation without focus escaping behind the dialog; press `Escape` to close the crisis dialog and confirm focus returns to the **`Conservatory Desalination & Heat-Recovery Trade-Off`** launch button.
   - **Narrow screen (`390×844` CSS px)**: Resize or emulate a `390×844` viewport and confirm `0 px` horizontal dialog/page overflow (`scrollWidth === clientWidth`) while the captured-trials table scrolls horizontally inside its own container (`393 px` table inside `304 px` scroll box) and all buttons/inputs remain reachable.

### Observed Production Rehearsal & Remaining Pre-Pilot Gates
- **Observed on Production (`https://igcse-science-orchcarbonhigh.vercel.app/`, commit `08fc53b388054fcca8a5bd81aa6d8f606cf63131`)**:
  - Verified exact UI labels, `Educator Preview (0 Assessed XP)` header state, and `SYN-C3-v2.0` controlled reference readings (`20%` → `13.0 °C`, `12.2 /min`, `10.0 kW`, `0.12 g/L`; `60%` → `23.0 °C`, `48.8 /min`, `30.0 kW`, `0.12 g/L`) with `Controlled comparison valid ✓`.
  - **Negative check**: Mismatched Row A value (`48.8 /min` bound to Trial A) flagged **`Row A Needs Attention`** and rejected submission at **`+0 XP`** with the exact mismatch alert (`12.2 /min, not 48.8 /min`).
  - **Positive check**: Correcting Row A to `12.2 /min` displayed **`Citations Bound ✓`** on both rows, confirmed **`Educator Mode preview validated (+0 assessed XP awarded; previously earned progress preserved).`**, and kept HUD progress at **`0 XP`** (`0/13 Crises`).
  - **Keyboard & narrow-screen check**: `Tab` / `ArrowRight` / `Enter` operated the flow end-to-end, `Escape` closed the dialog and restored focus to the `SYN-C3` launch button, and `390×844` emulated mobile layout measured **`0 px`** horizontal dialog/page overflow with scrollable trial table containment.
- **Pending Before Scored Classroom Pilot**:
  - **Physical Classroom Device & Assistive Tech Check**: Hands-on verification on actual school Chromebooks / touch iPads and external screen readers (VoiceOver / NVDA) remains pending (desktop headless Chrome emulation does not substitute for physical hardware or assistive technology).
  - **Classroom Teacher Sign-Off**: Human science-teacher sign-off on the Section 3 worksheet rubric and Section 1 `SYN-C3-v2.0` engineering simplifications remains pending.
