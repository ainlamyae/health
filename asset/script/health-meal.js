// The Meal page: prepared meals to add to a day. A meal is a row of the Physique tab with
// no date, holding only Consumption, its Breakdown and their totals; its form is Log's
// (openPhysiqueForm), showing just those. No chart or Insight mode reads one.

let mealCache = { entries: null, meals: [] };

// Every meal, in sheet order. The same array until the sheet is read again.
function allMeals() {
  if (mealCache.entries !== allPhysiqueEntries) {
    mealCache = { entries: allPhysiqueEntries, meals: allPhysiqueEntries.filter((p) => !p.date) };
  }
  return mealCache.meals;
}

// The sheet has no name for a meal, so it goes by its number among them, in sheet order.
function mealNumber(meal) {
  return String(allMeals().indexOf(meal) + 1);
}

let editMeal = null; // (meal) => opens its Edit at meal/<number>/

function initMeals() {
  editMeal = routedRowEdit('meal', allMeals, mealNumber, (meal) => openPhysiqueForm(meal));
  document.getElementById('add-meal-btn').addEventListener('click', () => openPhysiqueForm(null, { meal: true }));
  document.getElementById('log-meal-btn').addEventListener('click', logTickedMeals);
}

function renderMeals() {
  renderInBlock('meal', 'list', drawMeals);
}

function drawMeals() {
  const date = document.getElementById('meal-date');
  if (!date.value) date.value = localIso();
  const meals = allMeals();
  document.getElementById('meal-empty').hidden = meals.length > 0;
  // Ticks outlive a redraw (the sheet's answer replacing the device's copy).
  const ticked = new Set(tickedMeals().map((box) => box.dataset.meal));
  document.getElementById('meal-list').replaceChildren(...meals.map((meal) => makeMealCard(meal, ticked)));
  updateMealLogButton();
}

function tickedMeals() {
  return [...document.querySelectorAll('.meal-check:checked')];
}

// 📝 is live once something is ticked.
function updateMealLogButton() {
  const btn = document.getElementById('log-meal-btn');
  const n = tickedMeals().length;
  btn.disabled = n === 0;
  btn.title = n ? `Log ${n} ticked to the date above` : 'Tick meals to log them';
}

// One meal: the form's breakdown table without its source column, then its buttons and tick.
function makeMealCard(meal, ticked) {
  const card = document.createElement('div');
  card.className = 'card meal-card';
  const number = mealNumber(meal);

  const table = document.createElement('table');
  const head = document.querySelector('#physique-calc-breakdown thead').cloneNode(true);
  head.querySelector('th:last-child').remove();
  const body = document.createElement('tbody');
  const breakdown = parsePhysiqueBreakdown(meal.breakdown);
  if (breakdown.length) {
    estimateTefBreakdown(breakdown);
    const totals = breakdownTotals(breakdown);
    appendBreakdownRows(body, breakdown, {
      calories: meal.caloriesIn ?? totals.calories, protein: meal.proteinIn ?? totals.protein, tef: meal.tef,
      fiber: meal.fiber,
      fat: meal.fat,
      carbohydrate: meal.carbohydrate,
    });
  } else {
    body.append(renderEmptyRow(head.querySelectorAll('th').length, 'Not calculated yet: open ✏️, then 🧮 and 💾.'));
  }
  table.append(head, body);
  const box = document.createElement('div');
  box.className = 'table-responsive table-compact';
  box.append(table);

  const actions = document.createElement('div');
  actions.className = 'meal-actions';
  actions.append(
    makeRowActionButton({ emoji: '✏️', title: 'Edit', onClick: () => editMeal(meal) }),
    makeRowActionButton({ emoji: '🧬', title: 'Micronutrient', onClick: () => openPhysiqueMicronutrients(meal, true) }),
    makeRowActionButton({ emoji: '🗑️', title: 'Delete', onClick: () => deletePhysiqueEntry(meal) }),
  );
  const tick = document.createElement('input');
  tick.type = 'checkbox';
  tick.className = 'meal-check';
  tick.dataset.meal = editMeal.step(meal).slug;
  tick.checked = ticked.has(tick.dataset.meal);
  tick.title = 'Tick to log with 📝';
  tick.setAttribute('aria-label', `Log meal ${number}`);
  tick.addEventListener('change', updateMealLogButton);
  actions.append(tick);
  // The whole card toggles its tick, as an activity's does.
  card.addEventListener('click', (event) => {
    if (event.target === tick || event.target.closest('button')) return;
    tick.checked = !tick.checked;
    updateMealLogButton();
  });
  card.append(Object.assign(document.createElement('h3'), { textContent: number }), box, actions);
  return card;
}

// Opens the picked day's form with the ticked meals after what it already holds. Nothing is
// written until its 💾, so amounts can be changed and recalculated first.
function logTickedMeals() {
  const boxes = tickedMeals();
  const slugs = boxes.map((box) => box.dataset.meal);
  const meals = allMeals().filter((meal) => slugs.includes(editMeal.step(meal).slug));
  if (!meals.length) return;
  const date = document.getElementById('meal-date').value || localIso();
  routeRecordEdit('log', { slug: date, label: date });
  openPhysiqueForm(savedPhysiqueDay(date) ?? null, { date });
  meals.forEach(addMealToForm);
  setPhysiqueFormHint(`Add to ${date}'s Consumption`);
  boxes.forEach((box) => { box.checked = false; });
  updateMealLogButton();
}

function addMealToForm(meal) {
  const consumption = physiqueField('consumption');
  consumption.value = [consumption.value.trim(), meal.consumption.trim()].filter(Boolean).join('\n');
  const breakdown = [...parsePhysiqueBreakdown(physiqueField('breakdown').value), ...parsePhysiqueBreakdown(meal.breakdown)];
  [['calories-in', 'caloriesIn'], ['protein-in', 'proteinIn'], ['fiber', 'fiber'], ['fat', 'fat'], ['carbohydrate', 'carbohydrate'], ['tef', 'tef']]
    .forEach(([id, key]) => addToPhysiqueTotal(id, meal[key]));
  // The joined breakdown's own figures, where it has them.
  Object.entries(breakdownDayFigures(breakdown)).forEach(([key, value]) => { physiqueField(key).value = value; });
  renderPhysiqueBreakdown(breakdown, physiqueFieldNumber('calories-in'), physiqueFieldNumber('protein-in'));
  updatePhysiqueSleepDuration();
}
