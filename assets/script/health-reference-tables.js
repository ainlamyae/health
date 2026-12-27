// The Dietary Reference Intakes (National Academies, US and Canada) by life-stage group,
// and the calculation that reads them. No page code: health-reference-intakes.js shows it.
//
// Not the FDA Daily Values of health-nutrient-desired.js: a label's value is the highest
// need of any age from 4 up (calcium's 1,300 mg is a teenager's), so it fits no one person.

// Column order of every `amounts` list below. Pregnancy and lactation are tabled for 14–50.
const REFERENCE_GROUPS = [
  { key: 'c1', from: 1, label: 'Child, 1–3 years' },
  { key: 'c4', from: 4, label: 'Child, 4–8 years' },
  { key: 'm9', from: 9, label: 'Male, 9–13 years' },
  { key: 'm14', from: 14, label: 'Male, 14–18 years' },
  { key: 'm19', from: 19, label: 'Male, 19–30 years' },
  { key: 'm31', from: 31, label: 'Male, 31–50 years' },
  { key: 'm51', from: 51, label: 'Male, 51–70 years' },
  { key: 'm71', from: 71, label: 'Male, over 70 years' },
  { key: 'f9', from: 9, label: 'Female, 9–13 years' },
  { key: 'f14', from: 14, label: 'Female, 14–18 years' },
  { key: 'f19', from: 19, label: 'Female, 19–30 years' },
  { key: 'f31', from: 31, label: 'Female, 31–50 years' },
  { key: 'f51', from: 51, label: 'Female, 51–70 years' },
  { key: 'f71', from: 71, label: 'Female, over 70 years' },
  { key: 'p14', from: 14, label: 'Pregnant, 14–18 years' },
  { key: 'p19', from: 19, label: 'Pregnant, 19–30 years' },
  { key: 'p31', from: 31, label: 'Pregnant, 31–50 years' },
  { key: 'l14', from: 14, label: 'Breastfeeding, 14–18 years' },
  { key: 'l19', from: 19, label: 'Breastfeeding, 19–30 years' },
  { key: 'l31', from: 31, label: 'Breastfeeding, 31–50 years' },
];

// Column order of every `upper` list: the UL goes by age alone.
const REFERENCE_UPPER_AGES = [1, 4, 9, 14, 19, 31, 51, 71];

// Keyed by USDA FoodData Central name, as the Micronutrients tables are. `amounts` are per
// day in `unit`; `perKg` ones in mg per kg of body mass. `upperOf: 'supplements'`: the UL
// counts supplements (and, but for magnesium, fortified food) only.
// `kind`: as in health-nutrient-desired.js.
//                                             children      males                               females                             pregnancy          lactation
//                                             1–3   4–8     9–13  14–18 19–30 31–50 51–70 71+    9–13  14–18 19–30 31–50 51–70 71+    14–18 19–30 31–50  14–18 19–30 31–50
const REFERENCE_NUTRIENTS = [
  { group: 'Vitamins', rows: [
    { name: 'Vitamin A, RAE', label: 'Vitamin A (RAE)', unit: 'µg', basis: 'RDA', upperOf: 'preformed',
      amounts: [300, 400, 600, 900, 900, 900, 900, 900, 600, 700, 700, 700, 700, 700, 750, 770, 770, 1200, 1300, 1300],
      upper: [600, 900, 1700, 2800, 3000, 3000, 3000, 3000] },
    { name: 'Vitamin C, total ascorbic acid', label: 'Vitamin C', unit: 'mg', basis: 'RDA',
      amounts: [15, 25, 45, 75, 90, 90, 90, 90, 45, 65, 75, 75, 75, 75, 80, 85, 85, 115, 120, 120],
      upper: [400, 650, 1200, 1800, 2000, 2000, 2000, 2000] },
    { name: 'Vitamin D (D2 + D3)', label: 'Vitamin D', unit: 'µg', basis: 'RDA',
      amounts: [15, 15, 15, 15, 15, 15, 15, 20, 15, 15, 15, 15, 15, 20, 15, 15, 15, 15, 15, 15],
      upper: [63, 75, 100, 100, 100, 100, 100, 100] },
    { name: 'Vitamin E (alpha-tocopherol)', label: 'Vitamin E', unit: 'mg', basis: 'RDA', upperOf: 'supplements',
      amounts: [6, 7, 11, 15, 15, 15, 15, 15, 11, 15, 15, 15, 15, 15, 15, 15, 15, 19, 19, 19],
      upper: [200, 300, 600, 800, 1000, 1000, 1000, 1000] },
    { name: 'Vitamin K (phylloquinone)', label: 'Vitamin K', unit: 'µg', basis: 'AI',
      amounts: [30, 55, 60, 75, 120, 120, 120, 120, 60, 75, 90, 90, 90, 90, 75, 90, 90, 75, 90, 90] },
    { name: 'Thiamin', label: 'Thiamin (B1)', unit: 'mg', basis: 'RDA',
      amounts: [0.5, 0.6, 0.9, 1.2, 1.2, 1.2, 1.2, 1.2, 0.9, 1.0, 1.1, 1.1, 1.1, 1.1, 1.4, 1.4, 1.4, 1.4, 1.4, 1.4] },
    { name: 'Riboflavin', label: 'Riboflavin (B2)', unit: 'mg', basis: 'RDA',
      amounts: [0.5, 0.6, 0.9, 1.3, 1.3, 1.3, 1.3, 1.3, 0.9, 1.0, 1.1, 1.1, 1.1, 1.1, 1.4, 1.4, 1.4, 1.6, 1.6, 1.6] },
    { name: 'Niacin', label: 'Niacin (B3)', unit: 'mg', basis: 'RDA', upperOf: 'supplements',
      amounts: [6, 8, 12, 16, 16, 16, 16, 16, 12, 14, 14, 14, 14, 14, 18, 18, 18, 17, 17, 17],
      upper: [10, 15, 20, 30, 35, 35, 35, 35] },
    { name: 'Pantothenic acid', label: 'Pantothenic acid (B5)', unit: 'mg', basis: 'AI',
      amounts: [2, 3, 4, 5, 5, 5, 5, 5, 4, 5, 5, 5, 5, 5, 6, 6, 6, 7, 7, 7] },
    { name: 'Vitamin B-6', label: 'Vitamin B6', unit: 'mg', basis: 'RDA',
      amounts: [0.5, 0.6, 1.0, 1.3, 1.3, 1.3, 1.7, 1.7, 1.0, 1.2, 1.3, 1.3, 1.5, 1.5, 1.9, 1.9, 1.9, 2.0, 2.0, 2.0],
      upper: [30, 40, 60, 80, 100, 100, 100, 100] },
    { name: 'Biotin', label: 'Biotin (B7)', unit: 'µg', basis: 'AI',
      amounts: [8, 12, 20, 25, 30, 30, 30, 30, 20, 25, 30, 30, 30, 30, 30, 30, 30, 35, 35, 35] },
    { name: 'Folate, DFE', label: 'Folate (DFE)', unit: 'µg', basis: 'RDA', upperOf: 'supplements',
      amounts: [150, 200, 300, 400, 400, 400, 400, 400, 300, 400, 400, 400, 400, 400, 600, 600, 600, 500, 500, 500],
      upper: [300, 400, 600, 800, 1000, 1000, 1000, 1000] },
    { name: 'Vitamin B-12', label: 'Vitamin B12', unit: 'µg', basis: 'RDA',
      amounts: [0.9, 1.2, 1.8, 2.4, 2.4, 2.4, 2.4, 2.4, 1.8, 2.4, 2.4, 2.4, 2.4, 2.4, 2.6, 2.6, 2.6, 2.8, 2.8, 2.8] },
    { name: 'Choline, total', label: 'Choline', unit: 'mg', basis: 'AI',
      amounts: [200, 250, 375, 550, 550, 550, 550, 550, 375, 400, 425, 425, 425, 425, 450, 450, 450, 550, 550, 550],
      upper: [1000, 1000, 2000, 3000, 3500, 3500, 3500, 3500] },
  ] },
  { group: 'Minerals', rows: [
    { name: 'Calcium, Ca', label: 'Calcium', unit: 'mg', basis: 'RDA',
      amounts: [700, 1000, 1300, 1300, 1000, 1000, 1000, 1200, 1300, 1300, 1000, 1000, 1200, 1200, 1300, 1000, 1000, 1300, 1000, 1000],
      upper: [2500, 2500, 3000, 3000, 2500, 2500, 2000, 2000] },
    { name: 'Phosphorus, P', label: 'Phosphorus', unit: 'mg', basis: 'RDA',
      amounts: [460, 500, 1250, 1250, 700, 700, 700, 700, 1250, 1250, 700, 700, 700, 700, 1250, 700, 700, 1250, 700, 700],
      upper: [3000, 3000, 4000, 4000, 4000, 4000, 4000, 3000], upperPregnant: 3500 },
    { name: 'Magnesium, Mg', label: 'Magnesium', unit: 'mg', basis: 'RDA', upperOf: 'supplements',
      amounts: [80, 130, 240, 410, 400, 420, 420, 420, 240, 360, 310, 320, 320, 320, 400, 350, 360, 360, 310, 320],
      upper: [65, 110, 350, 350, 350, 350, 350, 350] },
    { name: 'Potassium, K', label: 'Potassium', unit: 'mg', basis: 'AI',
      amounts: [2000, 2300, 2500, 3000, 3400, 3400, 3400, 3400, 2300, 2300, 2600, 2600, 2600, 2600, 2600, 2900, 2900, 2500, 2800, 2800] },
    // Still the 2005 figures: the 2019 sodium and potassium report left chloride alone.
    { name: 'Chloride', label: 'Chloride', unit: 'mg', basis: 'AI', kind: 'reference',
      amounts: [1500, 1900, 2300, 2300, 2300, 2300, 2000, 1800, 2300, 2300, 2300, 2300, 2000, 1800, 2300, 2300, 2300, 2300, 2300, 2300],
      upper: [2300, 2900, 3400, 3600, 3600, 3600, 3600, 3600] },
    { name: 'Iron, Fe', label: 'Iron', unit: 'mg', basis: 'RDA',
      amounts: [7, 10, 8, 11, 8, 8, 8, 8, 8, 15, 18, 18, 8, 8, 27, 27, 27, 10, 9, 9],
      upper: [40, 40, 40, 45, 45, 45, 45, 45] },
    { name: 'Zinc, Zn', label: 'Zinc', unit: 'mg', basis: 'RDA',
      amounts: [3, 5, 8, 11, 11, 11, 11, 11, 8, 9, 8, 8, 8, 8, 12, 11, 11, 13, 12, 12],
      upper: [7, 12, 23, 34, 40, 40, 40, 40] },
    { name: 'Copper, Cu', label: 'Copper', unit: 'mg', basis: 'RDA',
      amounts: [0.34, 0.44, 0.7, 0.89, 0.9, 0.9, 0.9, 0.9, 0.7, 0.89, 0.9, 0.9, 0.9, 0.9, 1, 1, 1, 1.3, 1.3, 1.3],
      upper: [1, 3, 5, 8, 10, 10, 10, 10] },
    { name: 'Manganese, Mn', label: 'Manganese', unit: 'mg', basis: 'AI',
      amounts: [1.2, 1.5, 1.9, 2.2, 2.3, 2.3, 2.3, 2.3, 1.6, 1.6, 1.8, 1.8, 1.8, 1.8, 2.0, 2.0, 2.0, 2.6, 2.6, 2.6],
      upper: [2, 3, 6, 9, 11, 11, 11, 11] },
    { name: 'Selenium, Se', label: 'Selenium', unit: 'µg', basis: 'RDA',
      amounts: [20, 30, 40, 55, 55, 55, 55, 55, 40, 55, 55, 55, 55, 55, 60, 60, 60, 70, 70, 70],
      upper: [90, 150, 280, 400, 400, 400, 400, 400] },
    { name: 'Iodine, I', label: 'Iodine', unit: 'µg', basis: 'RDA',
      amounts: [90, 90, 120, 150, 150, 150, 150, 150, 120, 150, 150, 150, 150, 150, 220, 220, 220, 290, 290, 290],
      upper: [200, 300, 600, 900, 1100, 1100, 1100, 1100] },
    { name: 'Chromium, Cr', label: 'Chromium', unit: 'µg', basis: 'AI',
      amounts: [11, 15, 25, 35, 35, 35, 30, 30, 21, 24, 25, 25, 20, 20, 29, 30, 30, 44, 45, 45] },
    { name: 'Molybdenum, Mo', label: 'Molybdenum', unit: 'µg', basis: 'RDA',
      amounts: [17, 22, 34, 43, 45, 45, 45, 45, 34, 43, 45, 45, 45, 45, 50, 50, 50, 50, 50, 50],
      upper: [300, 600, 1100, 1700, 2000, 2000, 2000, 2000] },
    // Mostly from drinking water, which isn't logged: shown, never flagged as a gap. In µg, as USDA gives it.
    { name: 'Fluoride, F', label: 'Fluoride', unit: 'µg', basis: 'AI', kind: 'reference',
      amounts: [700, 1000, 2000, 3000, 4000, 4000, 4000, 4000, 2000, 3000, 3000, 3000, 3000, 3000, 3000, 3000, 3000, 3000, 3000, 3000],
      upper: [1300, 2200, 10000, 10000, 10000, 10000, 10000, 10000] },
  ] },
  { group: 'Fats and water', rows: [
    { name: 'PUFA 18:2 n-6 c,c', label: 'Omega-6, linoleic acid', unit: 'g', basis: 'AI',
      amounts: [7, 10, 12, 16, 17, 17, 14, 14, 10, 11, 12, 12, 11, 11, 13, 13, 13, 13, 13, 13] },
    { name: 'PUFA 18:3 n-3 c,c,c (ALA)', label: 'Omega-3, ALA', unit: 'g', basis: 'AI',
      amounts: [0.7, 0.9, 1.2, 1.6, 1.6, 1.6, 1.6, 1.6, 1.0, 1.1, 1.1, 1.1, 1.1, 1.1, 1.4, 1.4, 1.4, 1.3, 1.3, 1.3] },
    // Food and drinks together; 1 g = 1 mL.
    { name: 'Water', label: 'Water, food and drinks', unit: 'g', basis: 'AI',
      amounts: [1300, 1700, 2400, 3300, 3700, 3700, 3700, 3700, 2100, 2300, 2700, 2700, 2700, 2700, 3000, 3000, 3000, 3800, 3800, 3800] },
  ] },
  // Methionine + cysteine and phenylalanine + tyrosine are left out: the tables give them
  // only in pairs, which USDA reports as separate rows.
  { group: 'Protein and amino acids', rows: [
    { name: 'Histidine', label: 'Histidine', unit: 'g', basis: 'RDA', perKg: true,
      amounts: [21, 16, 17, 15, 14, 14, 14, 14, 15, 14, 14, 14, 14, 14, 18, 18, 18, 19, 19, 19] },
    { name: 'Isoleucine', label: 'Isoleucine', unit: 'g', basis: 'RDA', perKg: true,
      amounts: [28, 22, 22, 21, 19, 19, 19, 19, 21, 19, 19, 19, 19, 19, 25, 25, 25, 30, 30, 30] },
    { name: 'Leucine', label: 'Leucine', unit: 'g', basis: 'RDA', perKg: true,
      amounts: [63, 49, 49, 47, 42, 42, 42, 42, 47, 44, 42, 42, 42, 42, 56, 56, 56, 62, 62, 62] },
    { name: 'Lysine', label: 'Lysine', unit: 'g', basis: 'RDA', perKg: true,
      amounts: [58, 46, 46, 43, 38, 38, 38, 38, 43, 40, 38, 38, 38, 38, 51, 51, 51, 52, 52, 52] },
    { name: 'Threonine', label: 'Threonine', unit: 'g', basis: 'RDA', perKg: true,
      amounts: [32, 24, 24, 22, 20, 20, 20, 20, 22, 21, 20, 20, 20, 20, 26, 26, 26, 30, 30, 30] },
    { name: 'Tryptophan', label: 'Tryptophan', unit: 'g', basis: 'RDA', perKg: true,
      amounts: [8, 6, 6, 6, 5, 5, 5, 5, 6, 5, 5, 5, 5, 5, 7, 7, 7, 9, 9, 9] },
    { name: 'Valine', label: 'Valine', unit: 'g', basis: 'RDA', perKg: true,
      amounts: [37, 28, 28, 27, 24, 24, 24, 24, 27, 24, 24, 24, 24, 24, 31, 31, 31, 35, 35, 35] },
  ] },
  { group: 'Stay under', rows: [
    { name: 'Sodium, Na', label: 'Sodium', unit: 'mg', basis: 'CDRR', kind: 'ceiling',
      amounts: [1200, 1500, 1800, 2300, 2300, 2300, 2300, 2300, 1800, 2300, 2300, 2300, 2300, 2300, 2300, 2300, 2300, 2300, 2300, 2300] },
    // No DRI: worked out in computeReferenceIntakes.
    { name: 'Caffeine', label: 'Caffeine', unit: 'mg', basis: 'EFSA', kind: 'ceiling' },
    // Zero for everyone: the WHO finds no safe amount, so no figure here reads as an allowance.
    { name: 'Alcohol, ethyl', label: 'Alcohol', unit: 'g', basis: 'WHO', kind: 'ceiling', amounts: Array(20).fill(0) },
  ] },
];

// The report each figure is taken from, by nutrient; the Basis column links to it.
const REFERENCE_REPORTS = [
  { title: 'Dietary Reference Intakes for Calcium, Phosphorus, Magnesium, Vitamin D, and Fluoride. National Academies, 1997', href: 'https://doi.org/10.17226/5776',
    nutrients: ['Phosphorus, P', 'Magnesium, Mg', 'Fluoride, F'] },
  { title: 'Dietary Reference Intakes for Thiamin, Riboflavin, Niacin, Vitamin B6, Folate, Vitamin B12, Pantothenic Acid, Biotin, and Choline. National Academies, 1998', href: 'https://doi.org/10.17226/6015',
    nutrients: ['Thiamin', 'Riboflavin', 'Niacin', 'Vitamin B-6', 'Folate, DFE', 'Vitamin B-12', 'Pantothenic acid', 'Biotin', 'Choline, total'] },
  { title: 'Dietary Reference Intakes for Vitamin C, Vitamin E, Selenium, and Carotenoids. National Academies, 2000', href: 'https://doi.org/10.17226/9810',
    nutrients: ['Vitamin C, total ascorbic acid', 'Vitamin E (alpha-tocopherol)', 'Selenium, Se'] },
  { title: 'Dietary Reference Intakes for Vitamin A, Vitamin K, Arsenic, Boron, Chromium, Copper, Iodine, Iron, Manganese, Molybdenum, Nickel, Silicon, Vanadium, and Zinc. National Academies, 2001', href: 'https://doi.org/10.17226/10026',
    nutrients: ['Vitamin A, RAE', 'Vitamin K (phylloquinone)', 'Chromium, Cr', 'Copper, Cu', 'Iodine, I', 'Iron, Fe', 'Manganese, Mn', 'Molybdenum, Mo', 'Zinc, Zn'] },
  { title: 'Dietary Reference Intakes for Energy, Carbohydrate, Fiber, Fat, Fatty Acids, Cholesterol, Protein, and Amino Acids. National Academies, 2005', href: 'https://doi.org/10.17226/10490',
    nutrients: ['Total lipid (fat)', 'Carbohydrate, by difference', 'PUFA 18:2 n-6 c,c', 'PUFA 18:3 n-3 c,c,c (ALA)', 'Histidine', 'Isoleucine', 'Leucine', 'Lysine', 'Threonine', 'Tryptophan', 'Valine'] },
  { title: 'Dietary Reference Intakes for Water, Potassium, Sodium, Chloride, and Sulfate. National Academies, 2005', href: 'https://doi.org/10.17226/10925',
    nutrients: ['Water', 'Chloride'] },
  { title: 'Dietary Reference Intakes for Calcium and Vitamin D. National Academies, 2011', href: 'https://doi.org/10.17226/13050',
    nutrients: ['Calcium, Ca', 'Vitamin D (D2 + D3)'] },
  { title: 'Dietary Reference Intakes for Sodium and Potassium. National Academies, 2019', href: 'https://doi.org/10.17226/25353',
    nutrients: ['Sodium, Na', 'Potassium, K'] },
  { title: 'Scientific Opinion on the safety of caffeine. EFSA, 2015', href: 'https://doi.org/10.2903/j.efsa.2015.4102',
    nutrients: ['Caffeine'] },
  { title: 'No level of alcohol consumption is safe for our health. WHO, 2023', href: 'https://www.who.int/europe/news/item/04-01-2023-no-level-of-alcohol-consumption-is-safe-for-our-health',
    nutrients: ['Alcohol, ethyl'] },
  { title: 'Helms et al. A systematic review of dietary protein during caloric restriction in resistance trained lean athletes. 2014', href: 'https://doi.org/10.1123/ijsnem.2013-0054',
    nutrients: ['Protein'] },
  { title: 'Dietary Guidelines for Americans, 2020–2025. USDA and HHS, 2020', href: 'https://www.dietaryguidelines.gov/sites/default/files/2020-12/Dietary_Guidelines_for_Americans_2020-2025.pdf',
    nutrients: ['Fiber, total dietary'] },
];

const referenceReportOf = (name) => REFERENCE_REPORTS.find((report) => report.nutrients.includes(name)) || null;

const REFERENCE_IRON_MENSTRUATING_MG = 18;
const REFERENCE_IRON_NOT_MENSTRUATING_MG = 8;
const REFERENCE_IRON_VEGETARIAN_FACTOR = 1.8;
const REFERENCE_ZINC_VEGETARIAN_FACTOR = 1.5;
const REFERENCE_SMOKER_VITAMIN_C_MG = 35;
const REFERENCE_CAFFEINE_ADULT_MG = 400;
const REFERENCE_CAFFEINE_PREGNANT_MG = 200;
const REFERENCE_CAFFEINE_MINOR_MG_PER_KG = 3;
const REFERENCE_AGE_MIN = 1;
const REFERENCE_AGE_MAX = 120;

// The profile with what can't apply put back to its default: a man isn't pregnant, and
// periods choose the iron only of a woman of 19 or more who is neither pregnant nor nursing.
function normalizeReferenceProfile(profile) {
  const lifeStage = profile.sex === 'female' ? profile.lifeStage : 'none';
  const asksPeriods = profile.sex === 'female' && lifeStage === 'none' && profile.age >= 19;
  return { ...profile, lifeStage, menstruation: asksPeriods ? profile.menstruation : 'auto' };
}

// The column of REFERENCE_GROUPS a profile reads: the last of its series to have started.
// Pregnancy and lactation outside 14–50 take the nearest group.
function referenceGroupIndex({ sex, age, lifeStage }) {
  const child = lifeStage === 'none' && age < 9;
  const series = { pregnant: 'p', lactating: 'l' }[lifeStage] || (child ? 'c' : (sex === 'female' ? 'f' : 'm'));
  const columns = REFERENCE_GROUPS
    .map((group, index) => ({ ...group, index }))
    .filter((group) => group.key[0] === series);
  const started = columns.filter((group) => age >= group.from);
  return (started.at(-1) ?? columns[0]).index;
}

// Rounds floating-point dust, and the per-kg grams to 0.01.
const roundReference = (value) => Math.round(value * 100) / 100;

// Every requirement for a profile { sex, age, bodyMassKg (may be null), lifeStage, menstruation,
// diet, smoker }: { group, notes, sections: [{ group, rows }] }. A row's `amount` is null when
// it needs a body mass there isn't; `working` is its arithmetic when more than a table read.
function computeReferenceIntakes(rawProfile) {
  const profile = normalizeReferenceProfile(rawProfile);
  const { sex, age, bodyMassKg, lifeStage } = profile;
  const groupIndex = referenceGroupIndex(profile);
  const group = REFERENCE_GROUPS[groupIndex];
  // A pregnancy outside 14–50 takes its upper limits, too, from the group it reads.
  const upperAge = lifeStage === 'none' ? age : Math.min(Math.max(age, 14), 50);
  const upperIndex = REFERENCE_UPPER_AGES.filter((from) => upperAge >= from).length - 1;
  const notes = [];
  if (lifeStage !== 'none' && (age < 14 || age > 50)) {
    notes.push(`The tables cover ${lifeStage === 'pregnant' ? 'pregnancy' : 'breastfeeding'} at 14–50 years; this uses the nearest group. Ask your clinician for your own figures.`);
  }

  const calculate = (nutrient) => {
    const upper = lifeStage === 'pregnant' && nutrient.upperPregnant
      ? nutrient.upperPregnant
      : (nutrient.upper?.[upperIndex] ?? null);
    const row = { ...nutrient, kind: nutrient.kind || 'floor', upper, working: null };
    const { unit } = nutrient;

    if (nutrient.name === 'Caffeine') {
      const cap = lifeStage === 'none' ? REFERENCE_CAFFEINE_ADULT_MG : REFERENCE_CAFFEINE_PREGNANT_MG;
      if (age >= 18) return { ...row, amount: cap };
      if (bodyMassKg === null) return { ...row, amount: null };
      // By body mass under 18, but never over the adult figure.
      const byMass = Math.round(REFERENCE_CAFFEINE_MINOR_MG_PER_KG * bodyMassKg);
      const held = byMass > cap ? `, held at ${lifeStage === 'none' ? 'an adult\'s' : 'the pregnancy and breastfeeding figure of'} ${cap} mg` : '';
      return { ...row, amount: Math.min(byMass, cap), working: `${REFERENCE_CAFFEINE_MINOR_MG_PER_KG} mg/kg × ${bodyMassKg} kg  =  ${byMass} mg${held}` };
    }

    const tabled = nutrient.amounts[groupIndex];
    if (nutrient.perKg) {
      if (bodyMassKg === null) return { ...row, amount: null };
      const amount = roundReference(tabled * bodyMassKg / 1000);
      return { ...row, amount, working: `${tabled} mg/kg × ${bodyMassKg} kg / 1000  =  ${amount} g` };
    }

    let amount = tabled;
    const steps = [];
    if (nutrient.name === 'Vitamin C, total ascorbic acid' && profile.smoker) {
      amount += REFERENCE_SMOKER_VITAMIN_C_MG;
      steps.push(`${tabled} + ${REFERENCE_SMOKER_VITAMIN_C_MG} (smoker)`);
    }
    if (nutrient.name === 'Iron, Fe') {
      if (profile.menstruation !== 'auto') {
        amount = profile.menstruation === 'yes' ? REFERENCE_IRON_MENSTRUATING_MG : REFERENCE_IRON_NOT_MENSTRUATING_MG;
        if (amount !== tabled) steps.push(`${amount} (${profile.menstruation === 'yes' ? 'has periods' : 'no periods'}, not the age group's ${tabled})`);
      }
      if (profile.diet === 'vegetarian') {
        steps.push(`${steps.pop() ?? amount} × ${REFERENCE_IRON_VEGETARIAN_FACTOR} (vegetarian)`);
        amount = roundReference(amount * REFERENCE_IRON_VEGETARIAN_FACTOR);
      }
    }
    if (nutrient.name === 'Zinc, Zn' && profile.diet === 'vegetarian') {
      steps.push(`${tabled} × ${REFERENCE_ZINC_VEGETARIAN_FACTOR} (vegetarian: up to this much more)`);
      amount = roundReference(amount * REFERENCE_ZINC_VEGETARIAN_FACTOR);
    }
    let working = steps.length ? `${steps.join('')}  =  ${amount} ${unit}` : null;
    // A desired amount never tells anyone to go over the upper limit (a pregnant vegetarian's iron).
    if (steps.length && upper !== null && amount > upper) {
      working += `, held at the upper limit of ${upper} ${unit}`;
      notes.push(`${nutrient.label} works out above its upper limit, so it is held at ${upper} ${unit}. Ask your clinician.`);
      amount = upper;
    }
    return { ...row, amount, working };
  };

  const sections = REFERENCE_NUTRIENTS.map((section) => ({ group: section.group, rows: section.rows.map(calculate) }));
  if (sex === 'female' && lifeStage === 'none' && age >= 14 && (age <= 50 || profile.menstruation === 'yes')) {
    notes.push('If you could become pregnant: 400 µg a day of folic acid from supplements or fortified food, besides the folate in food.');
  }
  if (age > 50) notes.push('Over 50, get most vitamin B12 from fortified food or a supplement: many absorb less of it from food.');
  if (bodyMassKg === null) notes.push(`Enter a body mass for the amino acids${age < 18 ? ' and caffeine' : ''}; they are set per kilogram.`);
  return { profile, group, notes, sections };
}
