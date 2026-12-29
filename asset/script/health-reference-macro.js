// The DRI page's protein, fiber, fat and carbohydrate: a daily band each, from lean body
// mass, body mass and the desired daily intake. Tune's Save runs them too, on the rules
// saved here, so the grams follow a changed plan.

const MACRO_FORMULA_FIELDS = [
  // Lean-mass protein band (g/kg LBM).
  { key: 'PROTEIN_G_PER_KG_LBM_MIN', inputId: 'formula-protein-per-kg-min', fallback: () => PROTEIN_G_PER_KG_LBM_MIN_DEFAULT },
  { key: 'PROTEIN_G_PER_KG_LBM_MAX', inputId: 'formula-protein-per-kg-max', fallback: () => PROTEIN_G_PER_KG_LBM_MAX_DEFAULT },
  // Lean gain's protein band (g/kg body mass), saved only on that goal.
  { key: 'PROTEIN_G_PER_KG_GAIN_MIN', inputId: 'formula-protein-gain-min', goal: 'lean-gain', fallback: () => PROTEIN_G_PER_KG_GAIN_MIN_DEFAULT },
  { key: 'PROTEIN_G_PER_KG_GAIN_MAX', inputId: 'formula-protein-gain-max', goal: 'lean-gain', fallback: () => PROTEIN_G_PER_KG_GAIN_MAX_DEFAULT },
  { key: 'FIBER_G_PER_1000_KCAL_MIN', inputId: 'formula-fiber-per-1000kcal-min', fallback: () => FIBER_G_PER_1000_KCAL_MIN_DEFAULT },
  { key: 'FIBER_G_PER_KG_MAX', inputId: 'formula-fiber-per-kg-max', fallback: () => FIBER_G_PER_KG_MAX_DEFAULT },
  { key: 'FAT_PCT_OF_KCAL_MIN', inputId: 'formula-fat-pct-min', fallback: () => FAT_PCT_OF_KCAL_MIN_DEFAULT },
  { key: 'FAT_PCT_OF_KCAL_MAX', inputId: 'formula-fat-pct-max', fallback: () => FAT_PCT_OF_KCAL_MAX_DEFAULT },
  { key: 'CARB_PCT_OF_KCAL_MIN', inputId: 'formula-carb-pct-min', fallback: () => CARB_PCT_OF_KCAL_MIN_DEFAULT },
  { key: 'CARB_PCT_OF_KCAL_MAX', inputId: 'formula-carb-pct-max', fallback: () => CARB_PCT_OF_KCAL_MAX_DEFAULT },
];

// The page's Equations list; the AI's Plan mode gets it after Tune's (health-insight-plan.js).
const MACRO_EXPRESSION = `Daily protein band, scaled to lean mass
    P_min =  p_min × LBM
    P_max =  p_max × LBM
On the Lean gain goal, scaled to body mass instead
    P_min =  p_min × m̄
    P_max =  p_max × m̄
Fiber band — a floor from daily intake, a ceiling from body mass, never below the floor
    F_min =  b_min × (TEI / 1000)
    F_max =  max(b_max × m̄, F_min)
Fat band — both ends a share of intake, 20-35% AMDR
    G_min =  (k_min/100 × TEI) / 9
    G_max =  (k_max/100 × TEI) / 9
Carb band — both ends a share of intake, 45-65% AMDR
    C_min =  (q_min/100 × TEI) / 4
    C_max =  (q_max/100 × TEI) / 4`;

// A % of TEI band (the AMDR) at `kcalPerG`, its rows labelled `symbol`_min/_max.
const macroPctBand = (prefix, symbol, kcalPerG) => ({ rules, einKcal }) => {
  const pctMin = rules[`${prefix}_PCT_OF_KCAL_MIN`];
  const pctMax = rules[`${prefix}_PCT_OF_KCAL_MAX`];
  if (einKcal === null || pctMin === null || pctMax === null) return null;
  const minG = Math.round((pctMin / 100) * einKcal / kcalPerG);
  const maxG = Math.round((pctMax / 100) * einKcal / kcalPerG);
  return {
    minG, maxG,
    rows: [
      [`${symbol}_min`, `(${pctMin}% × ${einKcal}) / ${kcalPerG}  =  ${minG} g/day`],
      [`${symbol}_max`, `(${pctMax}% × ${einKcal}) / ${kcalPerG}  =  ${maxG} g/day`],
    ],
  };
};

// The protein rule a goal runs on: its Setting keys, and whether they scale body or lean mass.
function proteinRule(goal = bodyMassGoal()) {
  return goal === 'lean-gain'
    ? { keys: ['PROTEIN_G_PER_KG_GAIN_MIN', 'PROTEIN_G_PER_KG_GAIN_MAX'], byBodyMass: true, basis: 'Iraki 2019, g/kg body mass' }
    : { keys: ['PROTEIN_G_PER_KG_LBM_MIN', 'PROTEIN_G_PER_KG_LBM_MAX'], byBodyMass: false, basis: 'Helms 2014, g/kg LBM' };
}

// Each band: its nutrient, its group in the table, its Setting keys and its calculation, which is
// null when an input is missing.
const MACRO_BANDS = [
  {
    label: 'Protein', nutrient: 'Protein', prefix: 'PROTEIN', group: 'Protein and amino acids', basis: (goal) => proteinRule(goal).basis,
    savedBand: getProteinAbsoluteBandG,
    calculate({ rules, lbmKg, bodyMassKg, goal }) {
      const { keys, byBodyMass } = proteinRule(goal);
      const ends = keys.map((key) => rules[key]);
      const massKg = byBodyMass ? bodyMassKg : lbmKg;
      if (massKg === null || ends.includes(null)) return null;
      // Sorted, so a band typed backwards still works.
      const [low, high] = [Math.min(...ends), Math.max(...ends)];
      const minG = Math.round(massKg * low);
      const maxG = Math.round(massKg * high);
      return {
        minG, maxG, ruleValues: { [keys[0]]: low, [keys[1]]: high },
        rows: [['P_min', `${low} × ${massKg}  =  ${minG} g/day`], ['P_max', `${high} × ${massKg}  =  ${maxG} g/day`]],
      };
    },
  },
  {
    // A floor per 1000 kcal eaten, a ceiling per kg of body mass. A high intake's floor passes
    // that ceiling: it wins, since fiber has no upper limit, and equal ends mean "at least".
    label: 'Dietary fiber', nutrient: 'Fiber, total dietary', prefix: 'FIBER', group: 'Carbohydrate and fiber', basis: 'USDA 2020, g/1,000 kcal',
    savedBand: getFiberAbsoluteBandG,
    calculate({ rules, bodyMassKg, einKcal }) {
      const perKcalMin = rules.FIBER_G_PER_1000_KCAL_MIN;
      const perKgMax = rules.FIBER_G_PER_KG_MAX;
      if (bodyMassKg === null || einKcal === null || perKcalMin === null || perKgMax === null) return null;
      const minG = Math.round(perKcalMin * (einKcal / 1000));
      const ceilingG = Math.round(perKgMax * bodyMassKg);
      const maxG = Math.max(ceilingG, minG);
      return {
        minG, maxG,
        rows: [['F_min', `${perKcalMin} × (${einKcal} / 1000)  =  ${minG} g/day`], ['F_max', `${perKgMax} × ${bodyMassKg}  =  ${ceilingG} g/day${maxG > ceilingG ? `, raised to F_min  =  ${maxG} g/day` : ''}`]],
      };
    },
  },
  {
    label: 'Fat', nutrient: 'Total lipid (fat)', prefix: 'FAT', group: 'Fats and water', basis: 'AMDR 20–35% of TEI',
    savedBand: getFatAbsoluteBandG,
    calculate: macroPctBand('FAT', 'G', KCAL_PER_G_FAT),
  },
  {
    label: 'Carbohydrate', nutrient: 'Carbohydrate, by difference', prefix: 'CARB', group: 'Carbohydrate and fiber', basis: 'AMDR 45–65% of TEI',
    savedBand: getCarbAbsoluteBandG,
    calculate: macroPctBand('CARB', 'C', KCAL_PER_G_CARB),
  },
];

// A lean mass or intake typed over the calculated one on the DRI page, or null. It holds
// until cleared there, so Tune's Save keeps to it too.
const REFERENCE_LBM_KEY = 'NUTRIENT_LBM_KG';
const REFERENCE_TEI_KEY = 'NUTRIENT_TEI_KCAL';
const savedReferenceLbmKg = () => getSetting(REFERENCE_LBM_KEY, null);
const savedReferenceTeiKcal = () => getSetting(REFERENCE_TEI_KEY, null);

const typedMacroRules = () => Object.fromEntries(MACRO_FORMULA_FIELDS.map((f) => [f.key, formulaNumber(f.inputId)]));
const savedMacroRules = () => Object.fromEntries(MACRO_FORMULA_FIELDS.map((f) => [f.key, formulaFieldValue(f)]));

// Every band with its `values`: { minG, maxG, rows }, or null.
function computeMacroBands({ goal = bodyMassGoal(), ...inputs }) {
  return MACRO_BANDS.map((band) => ({
    ...band,
    basis: typeof band.basis === 'function' ? band.basis(goal) : band.basis,
    values: band.calculate({ ...inputs, goal }),
  }));
}

// What Save writes for the bands: each one's rule beside the grams it gives.
function macroBandSettings(bands, rules, goal = bodyMassGoal()) {
  const settings = {};
  bands.forEach(({ prefix, values }) => {
    if (values === null) return;
    MACRO_FORMULA_FIELDS.filter((f) => f.key.startsWith(`${prefix}_`) && (!f.goal || f.goal === goal)).forEach((f) => { settings[f.key] = rules[f.key]; });
    Object.assign(settings, values.ruleValues, { [`${prefix}_DESIRED_G_MIN`]: values.minG, [`${prefix}_DESIRED_G_MAX`]: values.maxG });
  });
  return settings;
}
