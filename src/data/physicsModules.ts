import { ScienceModule } from '../types/science';

export const PHYSICS_MODULES: ScienceModule[] = [
  {
    id: 'P01',
    code: 'IGCSE Phys 0625-01A',
    discipline: 'physics',
    districtId: 'grid',
    title: 'Motion, Speed–Time Graphs & Density',
    questTitle: 'Coastal Tram Braking & Barge Buoyancy',
    npcName: 'Chief Ada Mensah',
    npcRole: 'Transit Physicist',
    everydayScenario:
      'Veridia’s electric tram must brake smoothly before the pier buffers, while steel cargo barges float only when average density stays below seawater (1.025 g/cm³).',
    questBrief:
      'Tune tram deceleration to stop cleanly within the 120 m pier platform (area under the v–t graph) AND load the barge within safe density < 0.90 g/cm³.',
    keyEquations: [
      'a = (v − u) / t   |   Distance = area under v–t graph',
      'ρ = m / V   (floats in seawater if ρ < 1.025 g/cm³)',
    ],
    objectives: [
      { code: '1.2.1–1.2.5', tier: 'Core', text: 'Define speed, velocity and acceleration; calculate distance from area under a speed–time graph.' },
      { code: '1.2.7', tier: 'Extended', text: 'Explain terminal velocity of a falling object when air resistance balances weight.' },
      { code: '1.4', tier: 'Core', text: 'Determine density ρ = m/V for regular and irregular solids and predict floating/sinking.' },
    ],
    controls: [
      { id: 'brakeDecel', label: 'Tram Braking Deceleration', unit: 'm/s²', min: 1.0, max: 6.0, step: 0.25, defaultValue: 1.25 },
      { id: 'cargoMassKg', label: 'Barge Cargo Load', unit: 't', min: 20, max: 140, step: 10, defaultValue: 130 },
    ],
    missionGoalDescription: 'Stop the 24 m/s tram in ≤ 95 m (gentle braking ≤ 4.0 m/s²) AND keep barge density < 0.90 g/cm³ so it floats high above the waves.',
    quiz: [
      {
        tier: 'Core',
        question: 'On a speed–time graph, what does the AREA under the line represent?',
        options: ['Acceleration', 'Total distance travelled', 'Resultant force', 'Density'],
        correctIndex: 1,
        explanation: 'Area = speed × time (for rectangles/triangles), which equals total distance travelled.',
      },
      {
        tier: 'Extended',
        question: 'Why does a skydiver reach terminal velocity before opening the parachute?',
        options: [
          'Gravity switches off in mid-air',
          'Air resistance increases with speed until upward drag equals downward weight (zero resultant force)',
          'Mass decreases as they fall',
          'Momentum becomes zero',
        ],
        correctIndex: 1,
        explanation: 'At terminal velocity F_net = 0 because drag equals weight, so acceleration drops to zero and speed becomes constant.',
      },
    ],
    worldOffset: [5, 5],
  },
  {
    id: 'P02',
    code: 'IGCSE Phys 0625-01B',
    discipline: 'physics',
    districtId: 'grid',
    title: 'Forces, Moments, Momentum & Pressure',
    questTitle: 'Harbor Crane Balance & Crumple Zone',
    npcName: 'Chief Ada Mensah',
    npcRole: 'Structural Engineer',
    everydayScenario:
      'Tower cranes stay upright by balancing clockwise and anticlockwise moments, while car crumple zones extend collision time Δt to reduce peak impact force F = Δp / Δt.',
    questBrief:
      'Slide the crane counterweight to achieve rotational equilibrium (net moment ≈ 0 kN·m) AND tune bumper crumple duration to keep passenger collision force < 25 kN.',
    keyEquations: [
      'F = ma   |   Moment = F × ⊥d   (ΣM_cw = ΣM_acw)',
      'Impulse FΔt = Δp = mv − mu   |   p = F / A = ρgh',
    ],
    objectives: [
      { code: '1.5.1–1.5.2', tier: 'Extended', text: 'Apply Newton’s Laws (F = ma) and Hooke’s Law (F = kx) up to the limit of proportionality.' },
      { code: '1.5.2–1.5.3', tier: 'Core', text: 'Apply Principle of Moments and centre of gravity for equilibrium.' },
      { code: '1.6 & 1.8', tier: 'Extended', text: 'Use conservation of momentum, impulse (F = Δp/Δt) and liquid pressure Δp = ρgΔh.' },
    ],
    controls: [
      { id: 'counterDist', label: 'Counterweight Distance', unit: 'm', min: 2, max: 14, step: 0.5, defaultValue: 3.0 },
      { id: 'crumpleMs', label: 'Bumper Crumple Time Δt', unit: 'ms', min: 20, max: 220, step: 10, defaultValue: 30 },
    ],
    missionGoalDescription: 'Balance the 60 kN·m jib load within ±3 kN·m net moment AND lengthen crumple Δt so peak collision force falls below 25 kN.',
    quiz: [
      {
        tier: 'Core',
        question: 'A 400 N load sits 3.0 m right of a crane pivot. How far left must a 600 N counterweight sit to balance it?',
        options: ['1.5 m', '2.0 m', '3.0 m', '4.5 m'],
        correctIndex: 1,
        explanation: '400 × 3.0 = 1200 N·m; 1200 / 600 = 2.0 m.',
      },
      {
        tier: 'Extended',
        question: 'How do seatbelts and crumple zones protect passengers during a crash?',
        options: [
          'They reduce the change in momentum to zero',
          'They increase collision duration Δt for the same Δp, reducing average impact force F = Δp/Δt',
          'They double the car’s mass',
          'They convert momentum into electric charge',
        ],
        correctIndex: 1,
        explanation: 'For a fixed momentum change Δp, doubling impact time Δt halves the force exerted on passengers.',
      },
    ],
    worldOffset: [-4, 6],
  },
  {
    id: 'P03',
    code: 'IGCSE Phys 0625-01C',
    discipline: 'physics',
    districtId: 'grid',
    title: 'Energy, Work, Power & Renewables',
    questTitle: 'Pier Coaster & Island Clean Microgrid',
    npcName: 'Chief Ada Mensah',
    npcRole: 'Energy Systems Lead',
    everydayScenario:
      'Roller-coaster cars trade gravitational potential energy (mgh) for kinetic energy (½mv²) at the bottom of the loop, while Veridia pairs offshore wind with pumped hydro storage.',
    questBrief:
      'Set coaster drop height and track friction reduction so the car reaches ≥ 18 m/s cleanly through the loop, and raise grid efficiency ≥ 80% with renewable dispatch.',
    keyEquations: [
      'ΔE_p = mgΔh   |   E_k = ½mv²   |   W = Fd = ΔE',
      'P = ΔE / t   |   Efficiency = (useful output / total input) × 100%',
    ],
    objectives: [
      { code: '1.7.1–1.7.2', tier: 'Extended', text: 'Calculate gravitational potential energy, kinetic energy, mechanical work and power.' },
      { code: '1.7.3', tier: 'Core', text: 'Compare renewable vs non-renewable energy resources and interpret Sankey efficiency diagrams.' },
    ],
    controls: [
      { id: 'dropHeight', label: 'Coaster Hill Height', unit: 'm', min: 10, max: 45, step: 1, defaultValue: 12 },
      { id: 'frictionPct', label: 'Track Friction Drag', unit: '%', min: 2, max: 35, step: 1, defaultValue: 28 },
      { id: 'renewableMix', label: 'Wind + Hydro Share', unit: '%', min: 10, max: 100, step: 10, defaultValue: 20 },
    ],
    missionGoalDescription: 'Reach ≥ 18.0 m/s coaster speed at the valley (via E_p → E_k) AND achieve ≥ 80% system efficiency with clean renewable dispatch.',
    quiz: [
      {
        tier: 'Core',
        question: 'If an electric motor receives 500 J of electrical energy and outputs 375 J of useful mechanical work, what is its efficiency?',
        options: ['25%', '50%', '75%', '133%'],
        correctIndex: 2,
        explanation: 'Efficiency = (375 / 500) × 100% = 75%.',
      },
      {
        tier: 'Extended',
        question: 'Ignoring friction, a 2 kg trolley drops vertically by 5 m (g = 9.8 N/kg). What is its kinetic energy at the bottom?',
        options: ['10 J', '49 J', '98 J', '196 J'],
        correctIndex: 2,
        explanation: 'E_k gained = E_p lost = mgh = 2 × 9.8 × 5 = 98 J.',
      },
    ],
    worldOffset: [0, -6],
  },
  {
    id: 'P04',
    code: 'IGCSE Phys 0625-02A',
    discipline: 'physics',
    districtId: 'kitchen',
    title: 'Kinetic Particle Model & Gas Laws',
    questTitle: 'Bike Tyre Sun-Burst & Scuba Boyle Piston',
    npcName: 'Chef Mateo Silva',
    npcRole: 'Harbor Workshop Host',
    everydayScenario:
      'Leaving a road-bike tyre in hot afternoon sun raises internal gas pressure, while compressing a scuba syringe halves volume and doubles pressure (p₁V₁ = p₂V₂).',
    questBrief:
      'Compress the piston volume and calibrate Kelvin temperature so the gas cylinder reaches 300–360 kPa safely without exceeding the 400 kPa burst valve.',
    keyEquations: [
      'T(K) = θ(°C) + 273   (Absolute zero = −273 °C = 0 K)',
      'Boyle’s Law (const T): p₁V₁ = p₂V₂',
    ],
    objectives: [
      { code: '2.1.1–2.1.2', tier: 'Core', text: 'Relate gas pressure to particle collisions with container walls and explain Brownian motion.' },
      { code: '2.1.3', tier: 'Extended', text: 'Convert Celsius to Kelvin and apply Boyle’s Law (pV = constant at constant temperature).' },
    ],
    controls: [
      { id: 'volumeL', label: 'Cylinder Volume', unit: 'L', min: 1.0, max: 5.0, step: 0.25, defaultValue: 4.5 },
      { id: 'tempC', label: 'Gas Temperature', unit: '°C', min: 0, max: 120, step: 5, defaultValue: 20 },
    ],
    missionGoalDescription: 'Compress and tune the gas to hold pressure safely inside the 300–360 kPa scuba fill target (without tripping > 400 kPa).',
    quiz: [
      {
        tier: 'Core',
        question: 'What causes gas pressure on the inside walls of a bicycle tyre?',
        options: [
          'Gravity pulling gas downward',
          'Fast-moving gas particles colliding frequently with the inner walls, exerting force per unit area',
          'Static electricity between molecules',
          'Expansion of rubber atoms',
        ],
        correctIndex: 1,
        explanation: 'Every particle impact changes momentum and exerts a tiny outward force; summed over area this creates pressure.',
      },
      {
        tier: 'Extended',
        question: 'A scuba gas sample occupies 4.0 L at 100 kPa. At constant temperature, what is its pressure if compressed to 1.6 L?',
        options: ['40 kPa', '160 kPa', '250 kPa', '400 kPa'],
        correctIndex: 2,
        explanation: 'p₂ = (p₁V₁)/V₂ = (100 × 4.0) / 1.6 = 250 kPa.',
      },
    ],
    worldOffset: [6, -2],
  },
  {
    id: 'P05',
    code: 'IGCSE Phys 0625-02B',
    discipline: 'physics',
    districtId: 'kitchen',
    title: 'Thermal Properties & Heat Transfer',
    questTitle: 'The Unbeatable Coastal Coffee Flask',
    npcName: 'Chef Mateo Silva',
    npcRole: 'Culinary Physicist',
    everydayScenario:
      'To keep harbor ferry pilots’ coffee hot in freezing winds, a vacuum flask must defeat conduction (vacuum gap), convection (sealed stopper), and IR radiation (silvered wall).',
    questBrief:
      'Eliminate conduction/convection air gaps and select a shiny silvered interior wall with high-specific-heat water to cut cooling heat loss below 8 W.',
    keyEquations: [
      'ΔE = m c ΔT   (Specific heat capacity c_water = 4200 J/kg°C)',
      'Conduction (solids), Convection (fluids), Radiation (IR waves)',
    ],
    objectives: [
      { code: '2.2.2', tier: 'Extended', text: 'Calculate thermal energy transfer using specific heat capacity ΔE = mcΔT.' },
      { code: '2.3.1–2.3.3', tier: 'Core', text: 'Explain conduction via lattice vibrations/free electrons, convection via density currents, and IR radiation.' },
      { code: '2.3.4', tier: 'Core', text: 'Compare matte black vs shiny silver surfaces as emitters and absorbers of infrared radiation.' },
    ],
    controls: [
      { id: 'vacuumGap', label: 'Wall Vacuum Evacuation', unit: '%', min: 0, max: 100, step: 10, defaultValue: 10 },
      {
        id: 'surfaceFinish',
        label: 'Inner Wall Coating',
        unit: '',
        min: 0,
        max: 1,
        step: 1,
        defaultValue: 0,
        options: [
          { label: 'Matte Black (High Emissivity)', value: 0 },
          { label: 'Shiny Silvered (Reflects IR)', value: 1 },
        ],
      },
      { id: 'stopperSeal', label: 'Stopper Convection Seal', unit: '%', min: 0, max: 100, step: 10, defaultValue: 20 },
    ],
    missionGoalDescription: 'Combine ≥ 90% vacuum gap, shiny silvered IR wall, and ≥ 90% stopper seal to drop total heat loss rate below 8.0 W.',
    quiz: [
      {
        tier: 'Core',
        question: 'Why does a vacuum layer between two flask walls stop BOTH conduction and convection?',
        options: [
          'Vacuum reflects infrared rays',
          'Both conduction and convection require particles/matter, which are absent in a vacuum',
          'Vacuum lowers specific heat capacity',
          'Glass turns metallic in vacuum',
        ],
        correctIndex: 1,
        explanation: 'Thermal conduction needs vibrating/electron-carrying particles and convection needs fluid flow; neither occurs in vacuum.',
      },
      {
        tier: 'Extended',
        question: 'How much thermal energy is needed to heat 0.50 kg of water (c = 4200 J/kg°C) from 20 °C to 80 °C?',
        options: ['12,600 J', '42,000 J', '126,000 J', '168,000 J'],
        correctIndex: 2,
        explanation: 'ΔE = m c ΔT = 0.50 × 4200 × (80 − 20) = 126,000 J.',
      },
    ],
    worldOffset: [3, 6],
  },
  {
    id: 'P06',
    code: 'IGCSE Phys 0625-03A',
    discipline: 'physics',
    districtId: 'grid',
    title: 'Waves, Diffraction & Marine SONAR',
    questTitle: 'Harbor Seawall & Ultrasound Reef Echo',
    npcName: 'Chief Ada Mensah',
    npcRole: 'Marine Acoustics Engineer',
    everydayScenario:
      'Ocean swells diffract into the harbor mouth when wavelength matches gap width, while boats map reef depth using ultrasound echoes (v = 1500 m/s in seawater).',
    questBrief:
      'Match seawall gap width to wave wavelength for clean harbor calm/diffraction control AND tune SONAR ultrasound frequency (> 20 kHz) to pinpoint the 60 m reef echo.',
    keyEquations: [
      'v = f λ   (Wave speed = frequency × wavelength)',
      'Echo depth: d = (v × t) / 2',
    ],
    objectives: [
      { code: '3.1', tier: 'Core', text: 'Distinguish transverse vs longitudinal waves and relate v = fλ, reflection, refraction and diffraction.' },
      { code: '3.4', tier: 'Extended', text: 'Explain sound propagation, human audible range (20 Hz–20 kHz) and ultrasound echo-ranging / medical imaging.' },
    ],
    controls: [
      { id: 'wavelengthM', label: 'Wave Wavelength λ', unit: 'm', min: 2, max: 16, step: 1, defaultValue: 3 },
      { id: 'gapWidthM', label: 'Seawall Gap Width', unit: 'm', min: 2, max: 18, step: 1, defaultValue: 16 },
      { id: 'sonarFreqKHz', label: 'SONAR Frequency', unit: 'kHz', min: 5, max: 60, step: 5, defaultValue: 10 },
    ],
    missionGoalDescription: 'Achieve strong diffraction spreading (λ / gap ratio between 0.75 and 1.25) AND switch SONAR into ultrasound (> 20 kHz) for crisp reef echo.',
    quiz: [
      {
        tier: 'Core',
        question: 'A wave has frequency 5.0 Hz and wavelength 3.0 m. What is its wave speed?',
        options: ['0.6 m/s', '1.7 m/s', '8.0 m/s', '15.0 m/s'],
        correctIndex: 3,
        explanation: 'v = f λ = 5.0 × 3.0 = 15.0 m/s.',
      },
      {
        tier: 'Extended',
        question: 'A boat sends an ultrasound pulse (v = 1500 m/s) and receives the reef echo 0.080 s later. How deep is the reef?',
        options: ['30 m', '60 m', '120 m', '240 m'],
        correctIndex: 1,
        explanation: 'Distance down and back = 1500 × 0.080 = 120 m; one-way depth d = 120 / 2 = 60 m.',
      },
    ],
    worldOffset: [-6, -2],
  },
  {
    id: 'P07',
    code: 'IGCSE Phys 0625-03B',
    discipline: 'physics',
    districtId: 'grid',
    title: 'Light, Lenses, Optical Fibres & EM Spectrum',
    questTitle: 'Lighthouse Beam & Undersea Fibre-Optic Link',
    npcName: 'Chief Ada Mensah',
    npcRole: 'Photonics Specialist',
    everydayScenario:
      'Veridia’s lighthouse focuses beams with a converging lens, while high-speed coastal internet beams laser pulses through glass fibres using Total Internal Reflection (TIR).',
    questBrief:
      'Increase incidence angle past the glass critical angle (c = arcsin(1/n)) to lock 100% Total Internal Reflection inside the undersea fibre and align lens focal power.',
    keyEquations: [
      'n = sin(i) / sin(r)   |   sin(c) = 1 / n',
      'EM spectrum (long λ → short λ): Radio, Micro, IR, Visible, UV, X-ray, Gamma',
    ],
    objectives: [
      { code: '3.2.1–3.2.2', tier: 'Extended', text: 'Apply Snell’s Law n = sin i / sin r and Total Internal Reflection (i > c) in optical fibres.' },
      { code: '3.2.3–3.2.4', tier: 'Core', text: 'Draw converging lens ray diagrams (real vs virtual images) and prism dispersion of white light.' },
      { code: '3.3', tier: 'Core', text: 'Order the electromagnetic spectrum by wavelength/frequency and match everyday uses & hazards.' },
    ],
    controls: [
      { id: 'refractiveN', label: 'Glass Core Index n', unit: '', min: 1.30, max: 1.75, step: 0.05, defaultValue: 1.50 },
      { id: 'incidenceDeg', label: 'Fibre Incidence Angle i', unit: '°', min: 15, max: 75, step: 3, defaultValue: 24 },
      { id: 'lensFocalCm', label: 'Lighthouse Lens Focal Length', unit: 'cm', min: 10, max: 40, step: 2, defaultValue: 34 },
    ],
    missionGoalDescription: 'Exceed the critical angle (i > c) for 100% Total Internal Reflection in the fibre AND focus the lighthouse lens (f = 16–24 cm).',
    quiz: [
      {
        tier: 'Core',
        question: 'Which order shows electromagnetic waves from LONGEST wavelength to SHORTEST wavelength?',
        options: [
          'Gamma → X-ray → UV → Visible → IR → Microwave → Radio',
          'Radio → Microwave → IR → Visible → UV → X-ray → Gamma',
          'Visible → IR → Radio → UV → Gamma',
          'Microwave → Radio → Visible → Gamma',
        ],
        correctIndex: 1,
        explanation: 'Radio waves have the longest wavelength (lowest frequency); gamma rays have the shortest wavelength (highest energy).',
      },
      {
        tier: 'Extended',
        question: 'Glass has refractive index n = 1.50. What is its critical angle c in air?',
        options: ['19.5°', '30.0°', '41.8°', '60.0°'],
        correctIndex: 2,
        explanation: 'sin(c) = 1 / 1.50 = 0.667 → c = arcsin(0.667) ≈ 41.8°.',
      },
    ],
    worldOffset: [6, -3],
  },
  {
    id: 'P08',
    code: 'IGCSE Phys 0625-04A',
    discipline: 'physics',
    districtId: 'grid',
    title: 'Electrostatics, Circuits & Smart Sensors',
    questTitle: 'Dusk LDR Streetlights & Fuse Protection',
    npcName: 'Chief Ada Mensah',
    npcRole: 'Grid Protection Engineer',
    everydayScenario:
      'Harbor streetlights switch on automatically at dusk using a potential-divider LDR, while kitchen fuses melt safely if overload current exceeds the cable rating.',
    questBrief:
      'Lower ambient light so the LDR resistance climbs and trips the streetlight relay ON, while choosing a parallel load + 5 A fuse rating that runs safely without blowing.',
    keyEquations: [
      'V = I R   |   P = I V = I² R   |   E = I V t',
      'Series: R_T = R₁ + R₂   |   Parallel: 1/R_T = 1/R₁ + 1/R₂',
    ],
    objectives: [
      { code: '4.1–4.2', tier: 'Extended', text: 'Define electric charge Q = It, EMF, potential difference (W/Q), resistance and I–V graphs (ohmic, lamp, diode).' },
      { code: '4.3', tier: 'Core', text: 'Build series/parallel circuits and potential dividers using LDRs (light) and NTC thermistors (temperature).' },
      { code: '4.4', tier: 'Core', text: 'Select correct fuses, circuit breakers and earthing for electrical safety.' },
    ],
    controls: [
      { id: 'ambientLux', label: 'Harbor Light Level (LDR)', unit: 'lux', min: 5, max: 100, step: 5, defaultValue: 85 },
      { id: 'supplyV', label: 'Circuit Supply Voltage', unit: 'V', min: 6, max: 24, step: 2, defaultValue: 22 },
      { id: 'fuseRatingA', label: 'Fuse Cartridge Rating', unit: 'A', min: 1, max: 13, step: 1, defaultValue: 2 },
    ],
    missionGoalDescription: 'Trigger dusk lighting (ambient ≤ 25 lux → LDR switches lamps ON) AND keep current safely below a 5 A or 8 A fuse without blowing!',
    quiz: [
      {
        tier: 'Core',
        question: 'How does the resistance of an LDR change as darkness falls at sunset?',
        options: [
          'Resistance drops to zero',
          'Resistance increases sharply in the dark',
          'Resistance stays fixed like a copper wire',
          'It reverses battery polarity',
        ],
        correctIndex: 1,
        explanation: 'Light-Dependent Resistors have high resistance in darkness and low resistance in bright light.',
      },
      {
        tier: 'Extended',
        question: 'A 12 V harbor lamp draws 2.5 A for 60 seconds. How much electrical energy is transferred?',
        options: ['30 J', '300 J', '1,800 J', '720 J'],
        correctIndex: 2,
        explanation: 'E = I V t = 2.5 × 12 × 60 = 1,800 J.',
      },
    ],
    worldOffset: [-5, -5],
  },
  {
    id: 'P09',
    code: 'IGCSE Phys 0625-04B',
    discipline: 'physics',
    districtId: 'grid',
    title: 'Electromagnetism, Generators & Transformers',
    questTitle: 'Offshore Wind Turbine & 132 kV Grid Step-Up',
    npcName: 'Chief Ada Mensah',
    npcRole: 'High-Voltage Engineer',
    everydayScenario:
      'Spinning wind-turbine coils cut magnetic flux to generate AC electricity, which step-up transformers boost to 132 kV so long coastal cables waste minimal I²R heat.',
    questBrief:
      'Spin the turbine rotor and raise the transformer turns ratio (Ns / Np) to step transmission voltage ≥ 100 kV and slash cable I²R power loss below 3%.',
    keyEquations: [
      'V_p / V_s = N_p / N_s   |   I_p V_p = I_s V_s (100% efficient)',
      'Cable power loss: P_loss = I² R',
    ],
    objectives: [
      { code: '4.5.1–4.5.2', tier: 'Core', text: 'Demonstrate electromagnetic induction with a magnet and coil, and describe simple AC generators and DC motors.' },
      { code: '4.5.3', tier: 'Extended', text: 'Explain AC generator slip-rings, DC motor split-ring commutator (Fleming’s LHR), and Lenz’s law opposition.' },
      { code: '4.5.6', tier: 'Extended', text: 'Apply transformer turns ratio Vp/Vs = Np/Ns and explain high-voltage transmission to minimise I²R heating.' },
    ],
    controls: [
      { id: 'turbineRpm', label: 'Wind Rotor Speed', unit: 'rpm', min: 10, max: 120, step: 10, defaultValue: 30 },
      { id: 'turnsRatio', label: 'Transformer Step-Up (Ns/Np)', unit: '×', min: 1, max: 20, step: 1, defaultValue: 1 },
    ],
    missionGoalDescription: 'Generate stable AC power (rotor ≥ 60 rpm) AND step up voltage ≥ 12× to cut grid I²R transmission loss below 3.0%.',
    quiz: [
      {
        tier: 'Core',
        question: 'Why does a transformer require alternating current (AC) rather than steady direct current (DC)?',
        options: [
          'AC wires are thicker',
          'Only a continuously changing magnetic field induces an EMF in the secondary coil',
          'DC cannot pass through copper',
          'Iron cores repel DC',
        ],
        correctIndex: 1,
        explanation: 'Electromagnetic induction requires changing magnetic flux linking the secondary coil; steady DC creates a static field.',
      },
      {
        tier: 'Extended',
        question: 'Why are national grid power lines operated at very high voltage (e.g. 132 kV)?',
        options: [
          'High voltage eliminates resistance in aluminium cables',
          'For the same power P = IV, higher voltage means lower current I, dramatically reducing I²R thermal losses',
          'High voltage travels faster than light',
          'Pylons act as step-down batteries',
        ],
        correctIndex: 1,
        explanation: 'Halving current reduces I²R resistive heating loss to one-quarter.',
      },
    ],
    worldOffset: [0, 6],
  },
  {
    id: 'P10',
    code: 'IGCSE Phys 0625-05',
    discipline: 'physics',
    districtId: 'observatory',
    title: 'Nuclear Physics, Half-Life & Shielding',
    questTitle: 'Hospital Tc-99m Tracer & Foil-Mill Gauge',
    npcName: 'Prof. Soren Lindqvist',
    npcRole: 'Medical & Nuclear Physicist',
    everydayScenario:
      'Hospitals inject short-half-life Tc-99m gamma tracers (t½ = 6 h) for safe imaging, smoke alarms use easily stopped α particles, and aluminium foil mills use β beams.',
    questBrief:
      'Select radiation type, shielding material (Paper / Aluminium / Lead), and elapsed half-lives to safely block β/γ exposure below 5% while matching hospital tracer decay.',
    keyEquations: [
      'Activity halves every half-life t½: N(t) = N₀ (½)^(t / t½)',
      'α (⁴₂He, paper stops) | β (⁰₋₁e, Al stops) | γ (EM wave, thick Pb reduces)',
    ],
    objectives: [
      { code: '5.1', tier: 'Extended', text: 'Interpret Rutherford alpha-scattering evidence for a tiny, dense, positively charged nucleus.' },
      { code: '5.2.1–5.2.3', tier: 'Core', text: 'Compare ionising power, penetration and electric/magnetic deflection of α, β and γ emissions.' },
      { code: '5.2.4–5.2.5', tier: 'Extended', text: 'Define half-life (subtracting background count) and match α, β, γ half-lives to smoke alarms, thickness gauges and medical tracers.' },
    ],
    controls: [
      {
        id: 'emissionType',
        label: 'Source Emission',
        unit: '',
        min: 0,
        max: 2,
        step: 1,
        defaultValue: 2,
        options: [
          { label: 'Alpha (α)', value: 0 },
          { label: 'Beta (β)', value: 1 },
          { label: 'Gamma (γ)', value: 2 },
        ],
      },
      {
        id: 'shieldMaterial',
        label: 'Shield Barrier',
        unit: '',
        min: 0,
        max: 3,
        step: 1,
        defaultValue: 0,
        options: [
          { label: 'None (Air)', value: 0 },
          { label: 'Paper (0.2 mm)', value: 1 },
          { label: 'Aluminium (5 mm)', value: 2 },
          { label: 'Thick Lead (50 mm)', value: 3 },
        ],
      },
      { id: 'elapsedHalfLives', label: 'Decay Time (t / t½)', unit: 't½', min: 0, max: 5, step: 0.5, defaultValue: 0 },
    ],
    missionGoalDescription: 'Engage Thick Lead shielding (or let ≥ 4 half-lives elapse) so transmitted detector dose falls below 5% of initial unshielded beam.',
    quiz: [
      {
        tier: 'Core',
        question: 'Which radiation is stopped completely by a thin sheet of paper or a few centimetres of air?',
        options: ['Gamma rays', 'Beta particles', 'Alpha particles', 'X-rays'],
        correctIndex: 2,
        explanation: 'Alpha particles (⁴₂He nuclei) are heavy and +2 charged, so they ionise intensely over a very short range and are stopped by paper.',
      },
      {
        tier: 'Extended',
        question: 'A medical Tc-99m sample has activity 800 Bq (after subtracting 20 Bq background) and half-life 6 hours. What is its corrected activity after 18 hours?',
        options: ['400 Bq', '200 Bq', '100 Bq', '50 Bq'],
        correctIndex: 2,
        explanation: '18 h = 3 half-lives: 800 → 400 → 200 → 100 Bq.',
      },
    ],
    worldOffset: [-5, 3],
  },
  {
    id: 'P11',
    code: 'IGCSE Phys 0625-06A',
    discipline: 'physics',
    districtId: 'observatory',
    title: 'Earth, Seasons & Orbital Mechanics',
    questTitle: 'Solstice Solar Tracker & Weather Satellite Orbit',
    npcName: 'Prof. Soren Lindqvist',
    npcRole: 'Orbital Astrophysicist',
    everydayScenario:
      'Earth’s 23.5° axial tilt causes summer vs winter daylength and solar intensity, while weather satellites stay in circular orbit where gravity supplies centripetal force.',
    questBrief:
      'Set Earth’s axial tilt to its authentic 23.5° seasonal angle and position the Veridia weather satellite at geostationary/coastal orbital radius to lock orbital speed.',
    keyEquations: [
      'Average orbital speed: v = 2 π r / T',
      'Earth tilt = 23.5°   |   Earth-Sun light travel ≈ 500 s (8.3 min)',
    ],
    objectives: [
      { code: '6.1.1', tier: 'Core', text: 'Explain day/night, 23.5° axial tilt seasons and lunar phases.' },
      { code: '6.1.2', tier: 'Extended', text: 'Calculate orbital speed v = 2πr/T and explain why comets speed up near the Sun (gravitational PE → KE).' },
    ],
    controls: [
      { id: 'axialTiltDeg', label: 'Planetary Axial Tilt', unit: '°', min: 0, max: 45, step: 0.5, defaultValue: 0 },
      { id: 'orbitRadiusKm', label: 'Satellite Orbit Radius', unit: '×10³ km', min: 7, max: 42, step: 1, defaultValue: 10 },
    ],
    missionGoalDescription: 'Calibrate Earth’s 23.5° axial tilt (±1.5°) AND tune satellite orbital radius to 42×10³ km (geostationary T ≈ 24 h) to lock Veridia weather link.',
    quiz: [
      {
        tier: 'Core',
        question: 'What causes Northern Hemisphere summer to be warmer than winter?',
        options: [
          'Earth is much closer to the Sun in July',
          'Earth’s 23.5° axial tilt leans the Northern Hemisphere toward the Sun, giving longer days and steeper sun angles',
          'The Moon heats the atmosphere',
          'Earth spins faster in summer',
        ],
        correctIndex: 1,
        explanation: 'Axial tilt spreads solar energy over a smaller surface area (higher angle) and increases daylight hours.',
      },
      {
        tier: 'Extended',
        question: 'Why does an elliptical comet move fastest at perihelion (closest to the Sun)?',
        options: [
          'Solar wind pushes it from behind',
          'Gravitational potential energy converts into kinetic energy as it falls closer to the Sun',
          'Its mass shrinks when ice melts',
          'Gravity disappears far from the Sun',
        ],
        correctIndex: 1,
        explanation: 'Conservation of orbital mechanical energy: lower gravitational PE at smaller radius means higher KE and speed.',
      },
    ],
    worldOffset: [5, 3],
  },
  {
    id: 'P12',
    code: 'IGCSE Phys 0625-06B',
    discipline: 'physics',
    districtId: 'observatory',
    title: 'Stars, Redshift & Cosmology',
    questTitle: 'Supernova Lifecycle & Hubble Galaxy Spectrometer',
    npcName: 'Prof. Soren Lindqvist',
    npcRole: 'Cosmologist',
    everydayScenario:
      'Just as an ambulance siren drops in pitch as it speeds away, light from distant galaxies stretches toward the red end—proving space itself is expanding from the Big Bang.',
    questBrief:
      'Step through a massive star’s fusion lifecycle and scan distant galaxy redshifts to compute Hubble’s constant H₀ = v / d and estimate the age of the Universe (1 / H₀).',
    keyEquations: [
      'v = H₀ d   (H₀ ≈ 2.2 × 10⁻¹⁸ s⁻¹)',
      'Age of Universe ≈ d / v = 1 / H₀  (≈ 13.8 billion years)',
    ],
    objectives: [
      { code: '6.2.1', tier: 'Core', text: 'Describe the Sun as a main-sequence star powered by hydrogen fusion and identify galaxies including the Milky Way.' },
      { code: '6.2.1–6.2.2', tier: 'Extended', text: 'Trace low-mass (red giant → white dwarf) vs high-mass (red supergiant → supernova → neutron star/black hole) stellar evolution.' },
      { code: '6.2.3', tier: 'Extended', text: 'Interpret Redshift of galactic spectra and CMBR as evidence for the Big Bang and calculate Universe age from 1/H₀.' },
    ],
    controls: [
      { id: 'starMassSolar', label: 'Progenitor Star Mass', unit: 'M☉', min: 1, max: 25, step: 1, defaultValue: 1 },
      { id: 'galaxyDistMly', label: 'Target Galaxy Distance', unit: 'Mly', min: 50, max: 1000, step: 50, defaultValue: 100 },
    ],
    missionGoalDescription: 'Trigger a high-mass supernova/black-hole core (> 10 M☉) AND observe deep-space Redshift at distance ≥ 600 Mly (v ≥ 12,000 km/s).',
    quiz: [
      {
        tier: 'Core',
        question: 'What powers a stable main-sequence star like our Sun for billions of years?',
        options: [
          'Combustion of hydrogen gas in oxygen',
          'Nuclear fusion of hydrogen nuclei into helium nuclei in the core',
          'Radioactive fission of uranium',
          'Chemical battery discharge',
        ],
        correctIndex: 1,
        explanation: 'High core temperatures and pressures fuse hydrogen nuclei into helium, releasing vast nuclear energy.',
      },
      {
        tier: 'Extended',
        question: 'How does Redshift in light from distant galaxies support the Big Bang theory?',
        options: [
          'Galaxies are cooling down from red to blue',
          'Wavelengths are stretched because space is expanding; more distant galaxies recede faster (v ∝ d)',
          'Dust turns all blue light green',
          'Gravity pulls galaxies together',
        ],
        correctIndex: 1,
        explanation: 'Cosmological redshift shows galaxies moving away faster at greater distances, pointing back to a hot dense origin (also supported by CMBR).',
      },
    ],
    worldOffset: [0, -6],
  },
];
