// The appendix's calculators: the Health app's Plan, DRI and Physique log, taken from its own
// markup (app.html) and scripts and run here on example figures. No sign-in, and the
// starter sheet (asset/data/starter.json) stands in for a reader's own.

// The app's parts a paper has no use for: sign-in, addresses, navigation, start-up.
const APPENDIX_SKIPS = /(auth|drive|gate|router|page-nav|side-nav)\.js/;

const EXAMPLE_DAY = {
  'body-mass': '78.9',
  bedtime: '23:00',
  'wake-time': '07:00',
  consumption: '150g Chicken Breast\n200g Salmon\n100g Greek Yogurt\n50g Brown Lentils\n1x Seeded Multigrain Bread\n2x Egg\n10g Almond\n100g Ultrafiltered Skim Milk\n1x Chocolate\n100g Egg White\n20g Wheat Bran\n5g Flaxseed\n20g Whey Protein\n100g Broccoli\n100g Blueberry\n100g Carrot\n100g Tomato\n300g Almond Milk\n5g Walnut\n2000g Water',
  workout: '30x Leg Press\n36x Leg Extension (quads)\n10000 step Walk',
};

// The DRI boxes that are the plan's own: DRI id -> Plan id.
const SHARED_BOXES = {
  'reference-sex': 'formula-sex',
  'reference-height': 'formula-height',
  'reference-age': 'formula-age',
  'reference-body-mass': 'formula-body-mass-smooth',
};

// The day's Micronutrient Gaps against the DRI amounts on screen, as if they had been saved.
// Unmarked as typed over, or Reset would bring them back.
function measureDayAgainstDri() {
  const { profile, error } = readReferenceProfile();
  if (error) return;
  const desired = JSON.parse(referenceDesiredJson(computeReferenceIntakes(profile).sections));
  Object.values(desired).forEach((entry) => { delete entry.custom; });
  currentSettings.MICRONUTRIENT_DAILY_DESIRED_JSON = JSON.stringify(desired);
  updatePhysiqueSleepDuration();
}

// The DRI calculator on the plan calculator's person, lean mass and intake: a change to a
// shared box in either shows in both.
function linkDriToPlan(plan, dri) {
  // Nothing is saved here, so the plan on screen stands in for the saved one.
  window.referenceEnergy = () => ({ lbmKg: readPlanLbm()?.lbmKg ?? null, einKcal: formulaEinKcal(), intakeIsDefault: false });
  const fromPlan = () => {
    Object.entries(SHARED_BOXES).forEach(([id, planId]) => {
      const box = document.getElementById(id);
      if (box !== document.activeElement) box.value = document.getElementById(planId).value;
    });
    renderReferenceIntakes();
    measureDayAgainstDri();
  };
  // Bubbled here, so the app's own listeners have run.
  ['input', 'change', 'click'].forEach((type) => plan.addEventListener(type, fromPlan));
  ['input', 'change'].forEach((type) => dri.addEventListener(type, ({ target }) => {
    measureDayAgainstDri();
    if (!SHARED_BOXES[target.id] || !target.value) return;
    const box = document.getElementById(SHARED_BOXES[target.id]);
    box.value = target.value;
    box.dispatchEvent(new Event(type, { bubbles: true }));
  }));
  document.getElementById('reference-reset-btn').addEventListener('click', fromPlan);
  fromPlan();
}

function loadAppScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = false; // run in the app's order
    script.addEventListener('load', resolve, { once: true });
    script.addEventListener('error', () => reject(new Error(`${src} didn't load`)), { once: true });
    document.body.append(script);
  });
}

async function buildAppendix() {
  const [app, tabs] = await Promise.all([
    fetch('../app.html', { cache: 'no-store' }).then((res) => res.text()).then((html) => new DOMParser().parseFromString(html, 'text/html')),
    fetch('../asset/data/starter.json', { cache: 'no-store' }).then((res) => res.json()),
  ]);
  const take = (selector) => document.importNode(app.querySelector(selector), true);
  const hide = (root, selectors) => root.querySelectorAll(selectors).forEach((el) => { el.hidden = true; });

  const plan = document.getElementById('plan-calculator');
  const planPanel = take('#health-plan-panel');
  planPanel.className = ''; // not a panel here: no box, no folding
  plan.append(planPanel);
  const dri = document.getElementById('dri-calculator');
  const reference = take('#reference-intakes-panel');
  reference.className = '';
  dri.append(reference);
  const day = document.getElementById('day-calculator');
  const form = document.createElement('div');
  form.id = 'physique-modal';
  form.append(take('#physique-form'));
  day.append(form);
  document.body.append(take('#undo-toast'));

  // app.js registers its start-up with the page loader; the paper has none.
  window.healthSectionPage = { section: 'health', route: [], onRoute() {}, onBoot() {} };
  await Promise.all([...app.querySelectorAll('script[src^="asset/"]')]
    .map((script) => script.getAttribute('src'))
    .filter((src) => !APPENDIX_SKIPS.test(src) && !/(theme|page)-boot\.js/.test(src))
    // The page's own head already ran it (motion.js, config.js, offline.js).
    .filter((src) => !document.querySelector(`script[src="../${src}"]`))
    .map((src) => loadAppScript(`../${src}`)));

  // The starter foods and exercises, read as the app reads its sheet.
  const rows = (tab) => tabs.find((t) => t.tab === tab).rows;
  window.getValues = async () => ({ values: rows('NUTRITION') });
  window.renderNutritionList = () => {};
  // No AI here: a food or exercise outside the starter sheet is named, not looked up.
  window.aiExtractIngredients = async (notes) => {
    const unknown = splitNotesIntoSegments(notes).filter((line) => !extractKnownIngredients(line));
    throw new Error(`not in this sample's foods: ${unknown.join(', ')}. The Health app can look it up.`);
  };
  window.guessUnknownActivities = async () => [];
  await refreshNutrition();
  allActivities = rows('ACTIVITIES').slice(1).map(activityFromSheetRow).filter((a) => a.name);
  activitiesByName = new Map(allActivities.map((a) => [a.name.toLowerCase(), a]));
  activitiesDataLoaded = true;
  currentSettings = {
    HEIGHT_CM: PLAN_PROFILE_DEFAULTS.heightCm,
    BIRTH_DATE: `${new Date().getFullYear() - PLAN_PROFILE_DEFAULTS.age}-01-01`,
    SEX: 'male',
  };

  initFormulaPlayground();
  openFormulaPlayground();
  // The equations are the paper's own sections; saving and calibrating need a log.
  hide(plan, '.panel-header, #phase-history, #formula-save-btn, #formula-update-btn, .page-action-close, .formula-card:has(#formula-expression), h4, .table-responsive');

  initReferenceIntakes();
  linkDriToPlan(plan, dri);
  // The paper cites its sources in the text and lists them in References.
  hide(dri, '.panel-header, #reference-save-btn, .page-action-close, .formula-card:has(#reference-sources), .formula-card:has(#reference-supplements)');

  setupConsumptionAutocomplete();
  setupWorkoutAutocomplete();
  document.getElementById('physique-calc-btn').addEventListener('click', calculatePhysiqueDay);
  ['bedtime', 'wake-time', 'date', 'body-mass'].forEach((id) => physiqueField(id).addEventListener('input', updatePhysiqueSleepDuration));
  day.querySelector('form').addEventListener('submit', (event) => event.preventDefault());
  openPhysiqueForm(null);
  hide(day, '.modal-actions > :not(#physique-calc-btn)');
  Object.keys(LINE_CARDS).forEach(setupLineCard);
  Object.entries(EXAMPLE_DAY).forEach(([id, value]) => { physiqueField(id).value = value; });
  updatePhysiqueSleepDuration();
  await calculatePhysiqueDay();
}
