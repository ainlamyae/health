// Desired amounts per day for the Micronutrient Insight table, keyed by exact FDC
// nutrient name: the FDA's 2016 Daily Values (21 CFR 101.9(c)) plus the NASEM
// figures noted below. Not personalized. A nutrient with no published reference
// (fatty-acid isomers, individual sugars...) is left out.
// A MICRONUTRIENT_DAILY_DESIRED_JSON Setting of the same shape replaces the whole list.
//
// `amount` is the minimum (on a 'ceiling', the limit) and `max` the most a day; here, the
// lowest adult upper limit. `maxFrom`: that maximum counts only 'supplements' (and fortified
// food) or 'preformed' vitamin A (retinol). `custom`: the ends typed over on the DRI page.
// `kind`: 'floor' = get enough of, 'ceiling' = limit (e.g. sodium), 'reference' = shown, not flagged.
const NUTRIENT_DAILY_DESIRED_DEFAULT = {
  'Total lipid (fat)': { unit: 'g', amount: 78, kind: 'reference' },
  'Fatty acids, total saturated': { unit: 'g', amount: 20, kind: 'ceiling' },
  'Cholesterol': { unit: 'mg', amount: 300, kind: 'ceiling' },
  'Sodium, Na': { unit: 'mg', amount: 2300, kind: 'ceiling' },
  'Chloride': { unit: 'mg', amount: 2300, max: 3600, kind: 'reference' },
  'Carbohydrate, by difference': { unit: 'g', amount: 275, kind: 'reference' },
  'Fiber, total dietary': { unit: 'g', amount: 28, kind: 'floor' },
  'Protein': { unit: 'g', amount: 50, kind: 'floor' },
  'Vitamin D (D2 + D3)': { unit: 'µg', amount: 20, max: 100, kind: 'floor' },
  'Calcium, Ca': { unit: 'mg', amount: 1300, max: 2000, kind: 'floor' },
  'Iron, Fe': { unit: 'mg', amount: 18, max: 45, kind: 'floor' },
  'Potassium, K': { unit: 'mg', amount: 4700, kind: 'floor' },
  'Vitamin A, RAE': { unit: 'µg', amount: 900, max: 3000, maxFrom: 'preformed', kind: 'floor' },
  'Vitamin C, total ascorbic acid': { unit: 'mg', amount: 90, max: 2000, kind: 'floor' },
  'Vitamin E (alpha-tocopherol)': { unit: 'mg', amount: 15, max: 1000, maxFrom: 'supplements', kind: 'floor' },
  'Vitamin K (phylloquinone)': { unit: 'µg', amount: 120, kind: 'floor' },
  'Thiamin': { unit: 'mg', amount: 1.2, kind: 'floor' },
  'Riboflavin': { unit: 'mg', amount: 1.3, kind: 'floor' },
  'Niacin': { unit: 'mg', amount: 16, max: 35, maxFrom: 'supplements', kind: 'floor' },
  'Vitamin B-6': { unit: 'mg', amount: 1.7, max: 100, kind: 'floor' },
  'Folate, DFE': { unit: 'µg', amount: 400, max: 1000, maxFrom: 'supplements', kind: 'floor' },
  'Vitamin B-12': { unit: 'µg', amount: 2.4, kind: 'floor' },
  'Biotin': { unit: 'µg', amount: 30, kind: 'floor' },
  'Pantothenic acid': { unit: 'mg', amount: 5, kind: 'floor' },
  'Phosphorus, P': { unit: 'mg', amount: 1250, max: 3000, kind: 'floor' },
  'Iodine, I': { unit: 'µg', amount: 150, max: 1100, kind: 'floor' },
  'Magnesium, Mg': { unit: 'mg', amount: 420, max: 350, maxFrom: 'supplements', kind: 'floor' },
  'Zinc, Zn': { unit: 'mg', amount: 11, max: 40, kind: 'floor' },
  'Selenium, Se': { unit: 'µg', amount: 55, max: 400, kind: 'floor' },
  'Copper, Cu': { unit: 'mg', amount: 0.9, max: 10, kind: 'floor' },
  'Manganese, Mn': { unit: 'mg', amount: 2.3, max: 11, kind: 'floor' },
  'Chromium, Cr': { unit: 'µg', amount: 35, kind: 'floor' },
  'Molybdenum, Mo': { unit: 'µg', amount: 45, max: 2000, kind: 'floor' },
  'Choline, total': { unit: 'mg', amount: 550, max: 3500, kind: 'floor' },
  // No EPA/DHA: the only cited figure (~250mg/day) is for the two combined, and FDC
  // reports them separately.
  'PUFA 18:3 n-3 c,c,c (ALA)': { unit: 'g', amount: 1.6, kind: 'floor' },
  // NASEM 2004 Adequate Intake for total water, food and drinks (men's 3.7L, the
  // higher). Only meaningful if drinks are logged too: FDC's Water is what the
  // logged food holds, and ~80% normally comes from drinks.
  'Water': { unit: 'g', amount: 3700, kind: 'floor' },
  // FDA consumer guidance, not a DRI: up to ~400mg/day is safe for most adults.
  'Caffeine': { unit: 'mg', amount: 400, kind: 'ceiling' },
  // No alcohol: even a "moderate" ceiling reads as an allowance. DRI saves it as 0.
  // NASEM 2005 indispensable-amino-acid RDA (mg/kg/day) times a 70kg reference adult,
  // so approximate far from 70kg. Methionine, Cysteine, Phenylalanine and Tyrosine
  // are left out: NASEM only gives them in pairs, which FDC reports as separate rows.
  'Histidine': { unit: 'g', amount: 0.98, kind: 'floor' },
  'Isoleucine': { unit: 'g', amount: 1.33, kind: 'floor' },
  'Leucine': { unit: 'g', amount: 2.94, kind: 'floor' },
  'Lysine': { unit: 'g', amount: 2.66, kind: 'floor' },
  'Threonine': { unit: 'g', amount: 1.4, kind: 'floor' },
  'Tryptophan': { unit: 'g', amount: 0.35, kind: 'floor' },
  'Valine': { unit: 'g', amount: 1.68, kind: 'floor' },
};

// Older lists saved these as 'reference', so a shortfall never showed: with an amount, it is a minimum.
const OMEGA_3_MINIMUMS = ['PUFA 20:5 n-3 (EPA)', 'PUFA 22:6 n-3 (DHA)'];

function nutrientDailyDesired() {
  const raw = getSettingString('MICRONUTRIENT_DAILY_DESIRED_JSON', null);
  if (!raw) return NUTRIENT_DAILY_DESIRED_DEFAULT;
  try {
    // The whole list, not overrides: a nutrient deleted from it has no desired amount.
    const desired = JSON.parse(raw);
    Object.values(desired).forEach((entry) => { if (entry && entry.unit) entry.unit = standardUnit(entry.unit); });
    OMEGA_3_MINIMUMS.forEach((name) => { if (desired[name]?.kind === 'reference') desired[name].kind = 'floor'; });
    return desired;
  } catch {
    return NUTRIENT_DAILY_DESIRED_DEFAULT;
  }
}

// "1000~2500", or "420 (max 350 suppl.)" where the maximum counts only part of the intake.
// Without a minimum "max 2500"; with neither, nothing.
const DESIRED_MAX_FROM_LABELS = { supplements: 'suppl.', preformed: 'retinol' };
function desiredAmountText({ amount = null, max = null, maxFrom = null }, format = String) {
  if (amount === null) return max === null ? '' : `max ${format(max)}${maxFrom ? ` ${DESIRED_MAX_FROM_LABELS[maxFrom]}` : ''}`;
  if (max === null) return format(amount);
  if (maxFrom) return `${format(amount)} (max ${format(max)} ${DESIRED_MAX_FROM_LABELS[maxFrom]})`;
  return max > amount ? `${format(amount)}~${format(max)}` : format(amount);
}

// The MICRONUTRIENT_DAILY_DESIRED_JSON value with each patched name's { amount, max } set,
// unit/kind and every other nutrient kept. Plan's Save uses it so protein, fiber, fat and
// carbohydrate track its plan. With no valid setting yet, it starts from the default list.
function patchMicronutrientDailyDesiredAmounts(patch) {
  const raw = getSettingString('MICRONUTRIENT_DAILY_DESIRED_JSON', null);
  let overrides;
  try {
    overrides = raw ? JSON.parse(raw) : { ...NUTRIENT_DAILY_DESIRED_DEFAULT };
  } catch {
    overrides = { ...NUTRIENT_DAILY_DESIRED_DEFAULT };
  }
  Object.entries(patch).forEach(([name, ends]) => {
    const base = overrides[name] || NUTRIENT_DAILY_DESIRED_DEFAULT[name] || { unit: 'g', kind: 'floor' };
    overrides[name] = { ...base, ...ends };
  });
  return JSON.stringify(overrides);
}

// Below half its minimum a nutrient is very low (red).
const NUTRIENT_GAP_SEVERE_FLOOR_RATIO = 0.5;
// Below this % of its minimum a nutrient is low (orange); yours to set on the DRI page.
const NUTRIENT_GAP_KEY = 'NUTRIENT_GAP_PCT';
const NUTRIENT_GAP_PCT_DEFAULT = 80;
const nutrientGapPct = () => getSetting(NUTRIENT_GAP_KEY, NUTRIENT_GAP_PCT_DEFAULT);

// Flags only a shortfall on a floor nutrient; running over any desired amount is
// never colored.
function nutrientGapSeverity(kind, avgPerDay, desiredAmount) {
  if (kind !== 'floor') return null;
  if (!desiredAmount || avgPerDay === null) return null;
  const ratio = avgPerDay / desiredAmount;

  if (ratio >= nutrientGapPct() / 100) return null;
  return ratio < NUTRIENT_GAP_SEVERE_FLOOR_RATIO ? 'severe' : 'mild';
}
