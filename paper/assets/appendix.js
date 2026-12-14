// The appendix's calculators: the Health app's Tune and Physique log, taken from its own
// markup (app.html) and scripts and run here on example figures. No sign-in, and the
// starter sheet (assets/data/starter.json) stands in for a reader's own.

// The app's parts a paper has no use for: sign-in, addresses, navigation, start-up.
const APPENDIX_SKIPS = /(auth|drive|gate|router|page-nav|side-nav)\.js/;

const EXAMPLE_DAY = {
  'body-mass': '78.9',
  bedtime: '23:00',
  'wake-time': '07:00',
  consumption: '150g Chicken Breast\n100g Brown Lentils\n150g Onion\n30g Almond',
  workout: '30x Leg Press\n36x Leg Extension (quads)\n10000 step Walk',
};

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
    fetch('../app.html').then((res) => res.text()).then((html) => new DOMParser().parseFromString(html, 'text/html')),
    fetch('../assets/data/starter.json').then((res) => res.json()),
  ]);
  const take = (selector) => document.importNode(app.querySelector(selector), true);
  const hide = (root, selectors) => root.querySelectorAll(selectors).forEach((el) => { el.hidden = true; });

  const plan = document.getElementById('plan-calculator');
  const tune = take('#health-tune-panel');
  tune.className = ''; // not a panel here: no box, no folding
  plan.append(tune);
  const day = document.getElementById('day-calculator');
  const form = document.createElement('div');
  form.id = 'physique-modal';
  form.append(take('#physique-form'));
  day.append(form);
  document.body.append(take('#undo-toast'));

  // app.js registers its start-up with the page loader; the paper has none.
  window.healthSectionPage = { section: 'health', route: [], onRoute() {}, onBoot() {} };
  await Promise.all([...app.querySelectorAll('script[src^="assets/"]')]
    .map((script) => script.getAttribute('src'))
    .filter((src) => !APPENDIX_SKIPS.test(src) && !/(theme|page)-boot\.js/.test(src))
    .map((src) => loadAppScript(`../${src}`)));

  // The starter foods and exercises, read as the app reads its sheet.
  const rows = (tab) => tabs.find((t) => t.tab === tab).rows;
  window.getValues = async () => ({ values: rows('NUTRITION') });
  window.renderNutritionList = () => {};
  await refreshNutrition();
  allActivities = rows('ACTIVITIES').slice(1).map(activityFromSheetRow).filter((a) => a.name);
  activitiesByName = new Map(allActivities.map((a) => [a.name.toLowerCase(), a]));
  activitiesDataLoaded = true;
  currentSettings = {
    HEIGHT_CM: TUNE_PROFILE_DEFAULTS.heightCm,
    BIRTH_DATE: `${new Date().getFullYear() - TUNE_PROFILE_DEFAULTS.age}-01-01`,
    SEX: 'male',
  };

  initFormulaPlayground();
  openFormulaPlayground();
  // The equations are the paper's own sections; saving and calibrating need a log.
  hide(plan, '.panel-header, #formula-save-btn, #formula-update-btn, .page-action-close, .formula-card:has(#formula-expression), h4, .table-responsive');

  setupConsumptionAutocomplete();
  setupWorkoutAutocomplete();
  document.getElementById('physique-calc-btn').addEventListener('click', calculatePhysiqueDay);
  ['bedtime', 'wake-time', 'date', 'body-mass'].forEach((id) => physiqueField(id).addEventListener('input', updatePhysiqueSleepDuration));
  day.querySelector('form').addEventListener('submit', (event) => event.preventDefault());
  openPhysiqueForm(null);
  hide(day, '.modal-actions > :not(#physique-calc-btn)');
  Object.entries(EXAMPLE_DAY).forEach(([id, value]) => { physiqueField(id).value = value; });
  updatePhysiqueSleepDuration();
  await calculatePhysiqueDay();
}
