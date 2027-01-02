// The sleep schedule: when to sleep on working days and on days off, set on Setting → Sleep, and
// the three sleep bars of the Log form and the home page. A night belongs to the day it ends on, as
// in the Log, so Friday's into Saturday is a day off's.
//
// SLEEP_SCHEDULE is in SLEEP_JSON (setting-group.js), one for every day, apart from the plan:
// { work: { bed, wake }, off: { bed, wake }, work_days: [1…7, Monday first], tolerance_min }.
// The public holidays of the city's province count as days off, worked out for any year (publicHolidays).

const SLEEP_SCHEDULE_KEY = 'SLEEP_SCHEDULE';
const SLEEP_TOLERANCE_MIN_DEFAULT = 30;
// What the Setting page opens with before one is saved.
const SLEEP_SCHEDULE_DEFAULT = {
  work: { bed: '23:00', wake: '07:00' }, off: { bed: '23:00', wake: '07:00' }, work_days: [1, 2, 3, 4, 5], tolerance_min: SLEEP_TOLERANCE_MIN_DEFAULT,
};
const SLEEP_DAY_NAMES = { work: 'working day', off: 'day off' };
const WEEKDAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// --- The schedule -------------------------------------------------------------

let parsedSleepSchedule = { text: null, schedule: null };

// The schedule in force, its times in minutes, or null when none is saved.
function sleepSchedule() {
  const text = getSettingString(SLEEP_SCHEDULE_KEY, '');
  if (parsedSleepSchedule.text === text) return parsedSleepSchedule.schedule;
  const saved = parseJsonObject(text);
  const times = (kind) => {
    const [bed, wake] = ['bed', 'wake'].map((end) => parseClockTime(saved?.[kind]?.[end] ?? ''));
    return bed === null || wake === null ? null : { bed, wake, hours: sleepDurationHours(bed, wake) };
  };
  const [work, off] = ['work', 'off'].map(times);
  const schedule = work && off ? {
    work, off,
    workDays: Array.isArray(saved.work_days) ? saved.work_days : SLEEP_SCHEDULE_DEFAULT.work_days,
    toleranceMin: Number(saved.tolerance_min) || SLEEP_TOLERANCE_MIN_DEFAULT,
  } : null;
  parsedSleepSchedule = { text, schedule };
  return schedule;
}

// The home city, as "Waterloo, ON": Ledger's own row, which its weather and clock read too.
const CITY_KEY = 'WIDGET_DEFAULT_CITY';
const CITY_DEFAULT = 'Waterloo, ON';

// Each province's larger cities, and the public holidays its employees are due beside
// EVERYWHERE_HOLIDAYS. A holiday only some employers give isn't here.
const PROVINCES = {
  AB: { name: 'Alberta', cities: ['Calgary', 'Edmonton', 'Lethbridge', 'Red Deer'], holidays: ['Family Day', 'Victoria Day', 'Thanksgiving', 'Remembrance Day'] },
  BC: { name: 'British Columbia', cities: ['Abbotsford', 'Burnaby', 'Kelowna', 'Surrey', 'Vancouver', 'Victoria'], holidays: ['Family Day', 'Victoria Day', 'British Columbia Day', 'Truth and Reconciliation', 'Thanksgiving', 'Remembrance Day'] },
  MB: { name: 'Manitoba', cities: ['Brandon', 'Winnipeg'], holidays: ['Louis Riel Day', 'Victoria Day', 'Truth and Reconciliation', 'Thanksgiving'] },
  NB: { name: 'New Brunswick', cities: ['Fredericton', 'Moncton', 'Saint John'], holidays: ['Family Day', 'New Brunswick Day', 'Remembrance Day'] },
  NL: { name: 'Newfoundland and Labrador', cities: ['Corner Brook', "St. John's"], holidays: ['Remembrance Day'] },
  NS: { name: 'Nova Scotia', cities: ['Halifax', 'Sydney'], holidays: ['Heritage Day'] },
  NT: { name: 'Northwest Territories', cities: ['Yellowknife'], holidays: ['Victoria Day', 'Indigenous Peoples Day', 'Civic Holiday', 'Truth and Reconciliation', 'Thanksgiving', 'Remembrance Day'] },
  NU: { name: 'Nunavut', cities: ['Iqaluit'], holidays: ['Victoria Day', 'Nunavut Day', 'Civic Holiday', 'Truth and Reconciliation', 'Thanksgiving', 'Remembrance Day'] },
  ON: { name: 'Ontario', cities: ['Barrie', 'Brampton', 'Cambridge', 'Guelph', 'Hamilton', 'Kingston', 'Kitchener', 'London', 'Markham', 'Mississauga', 'Ottawa', 'Sudbury', 'Toronto', 'Waterloo', 'Windsor'], holidays: ['Family Day', 'Victoria Day', 'Thanksgiving', 'Boxing Day'] },
  PE: { name: 'Prince Edward Island', cities: ['Charlottetown', 'Summerside'], holidays: ['Islander Day', 'Truth and Reconciliation', 'Remembrance Day'] },
  QC: { name: 'Quebec', cities: ['Gatineau', 'Laval', 'Montreal', 'Quebec City', 'Sherbrooke'], holidays: ["National Patriots' Day", 'Saint-Jean-Baptiste Day', 'Thanksgiving'] },
  SK: { name: 'Saskatchewan', cities: ['Regina', 'Saskatoon'], holidays: ['Family Day', 'Victoria Day', 'Saskatchewan Day', 'Thanksgiving', 'Remembrance Day'] },
  YT: { name: 'Yukon', cities: ['Whitehorse'], holidays: ['Victoria Day', 'Indigenous Peoples Day', 'Discovery Day', 'Truth and Reconciliation', 'Thanksgiving', 'Remembrance Day'] },
};
const EVERYWHERE_HOLIDAYS = ["New Year's Day", 'Good Friday', 'Canada Day', 'Labour Day', 'Christmas Day'];
// On a weekend, these also give the next free weekday, as employers do.
const MOVED_HOLIDAYS = ["New Year's Day", 'Canada Day', 'Christmas Day', 'Boxing Day'];

// A city as typed in the sheet ("Waterloo", "waterloo, Ontario") -> { city, province }; an
// unlisted city keeps its name, and its province is null unless it is written beside it.
function parseCity(text) {
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const provinces = Object.entries(PROVINCES);
  // "waterloo on" too: a province after the city needs no comma.
  const words = String(text).replace(/[.\s]+$/, '').replace(/,/g, ' , ').split(/\s+/).filter(Boolean);
  const comma = words.indexOf(',');
  const isRegion = (at) => provinces.some(([code, { name: full }]) => same(code, words.slice(at).join(' ')) || same(full, words.slice(at).join(' ')));
  const at = comma > 0 ? comma : words.findIndex((_, i) => i > 0 && isRegion(i));
  const name = (at > 0 ? words.slice(0, at) : words).join(' ');
  const region = at > 0 ? words.slice(at + (comma > 0 ? 1 : 0)).join(' ').split(' ,')[0] : '';
  const province = (region ? provinces.find(([code, { name: full }]) => same(code, region) || same(full, region))
    : provinces.find(([, { cities }]) => cities.some((city) => same(city, name))))?.[0] ?? null;
  return { city: PROVINCES[province]?.cities.find((city) => same(city, name)) ?? name, province };
}

const cityText = ({ city, province }) => (province ? `${city}, ${province}` : city);
const savedCity = () => parseCity(getSettingString(CITY_KEY, CITY_DEFAULT));

const holidaysByYear = new Map();

// A province's public holidays of a year, as date -> name; none for an unknown one.
function publicHolidays(year, province) {
  if (!PROVINCES[province]) return new Map();
  const cacheKey = `${province} ${year}`;
  if (holidaysByYear.has(cacheKey)) return holidaysByYear.get(cacheKey);
  const day = (month, date) => new Date(year, month - 1, date, 12);
  // The nth Monday of a month.
  const monday = (month, n) => day(month, 1 + ((8 - day(month, 1).getDay()) % 7) + 7 * (n - 1));
  const february = monday(2, 3);
  const august = monday(8, 1);
  // The Monday before May 25.
  const may = day(5, 24 - ((day(5, 24).getDay() + 6) % 7));
  const dates = {
    "New Year's Day": day(1, 1), 'Family Day': february, 'Louis Riel Day': february, 'Heritage Day': february, 'Islander Day': february,
    'Good Friday': goodFriday(year), 'Victoria Day': may, "National Patriots' Day": may, 'Indigenous Peoples Day': day(6, 21),
    'Saint-Jean-Baptiste Day': day(6, 24), 'Canada Day': day(7, 1), 'Nunavut Day': day(7, 9),
    'British Columbia Day': august, 'New Brunswick Day': august, 'Saskatchewan Day': august, 'Civic Holiday': august,
    'Discovery Day': monday(8, 3), 'Labour Day': monday(9, 1), 'Truth and Reconciliation': day(9, 30), Thanksgiving: monday(10, 2),
    'Remembrance Day': day(11, 11), 'Christmas Day': day(12, 25), 'Boxing Day': day(12, 26),
  };
  const due = Object.entries(dates).filter(([name]) => EVERYWHERE_HOLIDAYS.includes(name) || PROVINCES[province].holidays.includes(name));
  const holidays = new Map(due.map(([name, date]) => [isoFromDate(date), name]));
  due.filter(([name, date]) => MOVED_HOLIDAYS.includes(name) && date.getDay() % 6 === 0).forEach(([name, date]) => {
    const next = new Date(date);
    while (next.getDay() % 6 === 0 || holidays.has(isoFromDate(next))) next.setDate(next.getDate() + 1);
    holidays.set(isoFromDate(next), name);
  });
  holidaysByYear.set(cacheKey, holidays);
  return holidays;
}

// Two days before Easter Sunday (the Gregorian computus of Meeus, Jones and Butcher).
function goodFriday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1 - 2, 12);
}

// The desired sleep of the night ending on `date`: { kind, holiday, bed, wake, hours, toleranceMin }, or null
// with no schedule. In the settings of the date's phase (withPhaseOf).
function desiredSleepWindow(date) {
  const schedule = sleepSchedule();
  if (!schedule) return null;
  const weekday = new Date(`${date}T12:00:00`).getDay() || 7;
  const holiday = publicHolidays(Number(date.slice(0, 4)), savedCity().province).get(date) ?? null;
  const kind = holiday || !schedule.workDays.includes(weekday) ? 'off' : 'work';
  return { kind, holiday, ...schedule[kind], toleranceMin: schedule.toleranceMin };
}

// Desired hours of a date's night; with no date, an average night of the week, for the plan.
// SLEEP_DESIRED_HOURS stands in where there is no schedule.
function desiredSleepHours(date = null) {
  const schedule = sleepSchedule();
  if (!schedule) return getSetting('SLEEP_DESIRED_HOURS', SLEEP_DESIRED_HOURS_DEFAULT);
  if (date) return desiredSleepWindow(date).hours;
  const workDays = schedule.workDays.length;
  return Math.round(((schedule.work.hours * workDays + schedule.off.hours * (7 - workDays)) / 7) * 10) / 10;
}

const desiredSleepHoursOn = (date) => withPhaseOf(date, () => desiredSleepHours(date));

// What of the settings sets the days' desired hours, to tell whether a save changed any (setting.js).
function desiredSleepKey({ SLEEP_SCHEDULE: text, SLEEP_DESIRED_HOURS: hours }) {
  const schedule = parseJsonObject(text);
  return schedule ? JSON.stringify([schedule.work, schedule.off, schedule.work_days]) : String(hours ?? SLEEP_DESIRED_HOURS_DEFAULT);
}

// --- The bars -----------------------------------------------------------------

// From clock time `b` to `a` the short way round midnight, in minutes: 23:40 is 40 after 23:00.
function clockDifference(a, b) {
  const half = MINUTES_PER_DAY / 2;
  return ((a - b + half + MINUTES_PER_DAY) % MINUTES_PER_DAY) - half;
}

// Green while both ends are within the tolerance, orange up to twice it, then red.
function sleepWindowVerdict(offMinutes, toleranceMin) {
  const worst = Math.max(...offMinutes.map(Math.abs));
  return worst <= toleranceMin ? true : worst <= 2 * toleranceMin ? 'caution' : false;
}

// "3:00-10:30", with no zero before the hour.
const clockRange = ({ bed, wake }) => [bed, wake].map((minutes) => formatClockTime24(minutes).replace(/^0/, '')).join('-');

// The same in hours, "3-10.5", to keep the bar's figures short; its hover has the clock times.
const hourRange = ({ bed, wake }) => [bed, wake].map((minutes) => roundPlaces(minutes / 60, 1) % 24).join('-');

// Bed to wake over the desired window, on one clock line with an hour to spare at each side.
function sleepWindowBar(slept, desired) {
  const bar = Object.assign(document.createElement('span'), { className: 'macro-bar' });
  const spans = [];
  let tone = null;
  let title = slept ? `Bed to wake ${clockRange(slept)}` : 'Bed to wake';
  // In minutes from the desired bedtime, so midnight is no break.
  const zero = desired?.bed ?? slept?.bed ?? 0;
  const span = ({ bed, wake }) => {
    const from = clockDifference(bed, zero);
    return { from, to: from + ((wake - bed + MINUTES_PER_DAY) % MINUTES_PER_DAY || MINUTES_PER_DAY) };
  };
  if (desired) spans.push(['from', 'to', span(desired)]);
  if (slept) spans.push(['start', 'end', span(slept)]);
  if (spans.length) {
    const left = Math.min(...spans.map(([, , s]) => s.from)) - 60;
    const right = Math.max(...spans.map(([, , s]) => s.to)) + 60;
    spans.forEach(([start, end, s]) => [[start, s.from], [end, s.to]].forEach(([name, at]) => (
      bar.style.setProperty(`--${name}`, `${(((at - left) / (right - left)) * 100).toFixed(1)}%`))));
    if (slept) bar.style.setProperty('--fill', `${((span(slept).to - span(slept).from) / (right - left) * 100).toFixed(1)}%`);
  }
  if (slept && desired) {
    const off = ['bed', 'wake'].map((end) => clockDifference(slept[end], desired[end]));
    tone = verdictTone(sleepWindowVerdict(off, desired.toleranceMin));
    const words = (minutes) => (minutes ? `${Math.abs(minutes)} min ${minutes > 0 ? 'late' : 'early'}` : 'on time');
    title += `: bed ${words(off[0])}, wake ${words(off[1])}`;
  }
  if (desired) title += `. Desired on ${desired.holiday ?? `a ${SLEEP_DAY_NAMES[desired.kind]}`}: ${clockRange(desired)}, ± ${desired.toleranceMin} min`;
  else title += '. Set your desired times in Setting → Sleep';
  bar.dataset.tone = tone ?? 'under';
  return barRow({ name: 'Window', title, bar, tone, value: [slept ? hourRange(slept) : '—', desired && hourRange(desired)].filter(Boolean).join(' / ') });
}

// A night's Window, Length and Sleep Deprivation Effect, each over what is desired of it: the same
// three on the Log form and the home page. `bed` and `wake` in minutes, null until both are logged.
function renderSleepBars(box, date, { bed, wake, deprivationKcal }) {
  const slept = bed === null || wake === null ? null : { bed, wake, hours: sleepDurationHours(bed, wake) };
  withPhaseOf(date, () => {
    const hours = desiredSleepHours(date);
    const kcal = slept ? deprivationKcal : null;
    box.replaceChildren(
      sleepWindowBar(slept, desiredSleepWindow(date)),
      rangeBar({ name: 'Length', title: 'Sleep length', text: String(slept?.hours ?? '—'), band: { min: hours, max: hours }, unit: 'hr', digits: 1,
        tone: slept ? verdictTone(shareVerdict(slept.hours, hours)) : null }),
      rangeBar({ name: 'SD', title: 'Sleep Deprivation Effect', text: String(kcal ?? '—'), band: { min: 0, max: 0 }, unit: 'kcal',
        full: SLEEP_DEPRIVATION_DOT_FULL_RED_KCAL, tone: kcal === null ? null : verdictTone(sleepDeprivationVerdict(kcal)) }),
    );
  });
}

// --- Setting → Sleep ----------------------------------------------------------

// Changed and not saved: a refresh leaves the page alone.
let sleepPageEdited = false;

const sleepPageBox = (id) => document.getElementById(`sleep-${id}`);
const sleepDayBoxes = () => [...document.querySelectorAll('#sleep-work-days input')];

// s as it is in force: blank where the plan takes the desired sleep.
function fillSleepPagePlan() {
  sleepPageBox('plan-hours').value = getSetting('PLAN_SLEEP_HOURS', '');
  sleepPageBox('rate').value = sleepDeprivationPctPerHour();
}

// The plan's sleep as the page has it, unsaved times and all.
function readSleepPagePlan() {
  const [hours, rate] = ['plan-hours', 'rate'].map((id) => typedNumber(sleepPageBox(id)));
  return { PLAN_SLEEP_HOURS: hours ?? '', [SLEEP_DEPRIVATION_PCT_PER_HOUR_KEY]: rate ?? '', [SLEEP_SCHEDULE_KEY]: sleepPageSchedule() };
}

// SD, as Plan has it in the mode it was saved in.
function renderSleepPagePlan() {
  if (settingsSheetMissing || !sleepDayBoxes().length) return;
  withFormulaOverrides(readSleepPagePlan(), () => {
    const entries = physiqueAsHealthEntries();
    const detail = calorieDesiredDetail(planBodyMassKg(entries));
    sleepPageBox('plan-hours').placeholder = desiredSleepHours();
    sleepPageBox('effect').textContent = !detail ? '—' : savedSolveFor() === 'HEALTHY_MASS'
      ? sleepDeprivationKcal(detail.bmr + detail.activityKcal - getCalorieDesiredKcal(entries) * detail.tefDivisor, detail.planSleepHours, detail.sleepDesiredHours)
      : detail.sleepDeprivationEffectKcal;
  });
}

// --- The city box: typed with suggestions, or 📍 ---

const LOCATION_TIMEOUT_MS = 10000;

// What the box suggests: the cities above, and any other found.
function suggestCities(found = []) {
  const listed = Object.entries(PROVINCES).flatMap(([province, { cities }]) => cities.map((city) => cityText({ city, province })));
  sleepPageBox('city-options').replaceChildren(...[...new Set([...found, ...listed])].map((city) => new Option('', city)));
}

// Canada's places of a name, as "Elora, ON", by Open-Meteo.
async function findCities(name) {
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=50&language=en&format=json`);
  if (!response.ok) throw new Error('The city search failed.');
  const places = (await response.json()).results ?? [];
  return places.filter((place) => place.country_code === 'CA' && /^PPL/.test(place.feature_code))
    .map((place) => parseCity(`${place.name}, ${place.admin1}`)).filter(({ province }) => province).map(cityText);
}

let citySearch = null;

// As it is typed, once the typing pauses; the cities above are there without a connection.
function searchCityTyped() {
  clearTimeout(citySearch);
  const typed = sleepPageBox('city').value.trim();
  if (typed.length < 3 || parseCity(typed).province) return;
  citySearch = setTimeout(async () => {
    try {
      const found = await findCities(typed);
      if (sleepPageBox('city').value.trim() === typed) suggestCities(found);
    } catch { /* the listed cities stay */ }
  }, 300);
}

// "elora" -> "Elora, ON", the city as it is saved.
async function completeCity() {
  const box = sleepPageBox('city');
  const typed = box.value.trim();
  let city = parseCity(typed);
  if (typed && !city.province && typed !== cityText(savedCity())) {
    const found = await findCities(typed).catch(() => []);
    city = parseCity(found.find((text) => parseCity(text).city.toLowerCase() === typed.toLowerCase()) ?? typed);
  }
  if (box.value.trim() === typed) box.value = cityText(city);
  checkUnsavedSoon();
}

// 📍: the browser's location, as its city (BigDataCloud). Asked for only here.
async function locateCity() {
  clearFieldError('sleep-status');
  try {
    const position = await new Promise((resolve, reject) => {
      if (!navigator.geolocation) reject(new Error('This browser has no location. Type your city.'));
      else navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error('Your location is not available. Allow it in the browser, or type your city.')), { timeout: LOCATION_TIMEOUT_MS });
    });
    const { latitude, longitude } = position.coords;
    const response = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`);
    const place = response.ok ? await response.json() : {};
    const city = parseCity(`${place.city || place.locality || ''}, ${place.principalSubdivision ?? ''}`);
    if (place.countryCode !== 'CA' || !city.city || !city.province) throw new Error('No Canadian city was found at your location. Type your city.');
    sleepPageBox('city').value = cityText(city);
    sleepPageEdited = true;
  } catch (err) {
    showFieldError('sleep-status', err.message);
  }
}

function fillSleepPage() {
  const schedule = { ...SLEEP_SCHEDULE_DEFAULT, ...parseJsonObject(savedSettings()[SLEEP_SCHEDULE_KEY]) };
  ['work', 'off'].forEach((kind) => ['bed', 'wake'].forEach((end) => { sleepPageBox(`${kind}-${end}`).value = schedule[kind][end]; }));
  sleepPageBox('work-days').replaceChildren(...WEEKDAY_NAMES.map((name, i) => {
    const label = document.createElement('label');
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: i + 1, checked: schedule.work_days.includes(i + 1) });
    label.append(box, ` ${name}`);
    return label;
  }));
  sleepPageBox('tolerance').value = schedule.tolerance_min;
  withFormulaOverrides(savedSettings(), () => { fillSleepPagePlan(); sleepPageBox('city').value = cityText(savedCity()); });
  suggestCities();
  renderSleepPageHours();
  markSaved('setting-sleep');
}

// Each pattern's hours and the plan's SD, as they are typed.
function renderSleepPageHours() {
  ['work', 'off'].forEach((kind) => {
    const [bed, wake] = ['bed', 'wake'].map((end) => parseClockTime(sleepPageBox(`${kind}-${end}`).value));
    sleepPageBox(`${kind}-hours`).textContent = bed === null || wake === null ? '—' : sleepDurationHours(bed, wake);
  });
  renderSleepPagePlan();
}

// The times and days as SLEEP_SCHEDULE has them.
function sleepPageSchedule() {
  const times = (kind) => Object.fromEntries(['bed', 'wake'].map((end) => [end, sleepPageBox(`${kind}-${end}`).value]));
  return JSON.stringify({
    work: times('work'), off: times('off'), work_days: sleepDayBoxes().filter((box) => box.checked).map((box) => Number(box.value)),
    tolerance_min: Number(sleepPageBox('tolerance').value),
  });
}

// The page as the settings it saves; throws on what can't be.
function readSleepPage() {
  const { work, off, tolerance_min: tolerance } = JSON.parse(sleepPageSchedule());
  if ([work, off].some(({ bed, wake }) => !bed || !wake || bed === wake)) throw new Error('Give a bed and a wake time for working days and for days off.');
  if (!(tolerance >= 1 && tolerance <= 240)) throw new Error('The tolerance must be from 1 to 240 minutes.');
  const values = readSleepPagePlan();
  const { PLAN_SLEEP_HOURS: hours, [SLEEP_DEPRIVATION_PCT_PER_HOUR_KEY]: rate } = values;
  if (hours === '' ? sleepPageBox('plan-hours').value.trim() : !(hours >= 0 && hours <= 24)) throw new Error('s must be from 0 to 24 hours, or blank for your desired sleep.');
  if (rate === '' || !(rate >= 0 && rate <= 100)) throw new Error('γ must be from 0 to 100% an hour.');
  // Written only once another is chosen: the row is Ledger's too.
  const city = parseCity(sleepPageBox('city').value);
  if (cityText(city) !== cityText(savedCity())) {
    if (!city.province) throw new Error('Pick a Canadian city from the suggestions, such as Waterloo, ON.');
    values[CITY_KEY] = cityText(city);
  }
  return withMacroTargets(values);
}

// With the other settings (renderSettingForms): none without a Setting tab in the sheet.
function renderSleepPage() {
  ['setting-sleep', 'sleep-save-btn'].forEach((id) => { document.getElementById(id).hidden = settingsSheetMissing; });
  if (!sleepPageEdited) fillSleepPage();
}

async function saveSleepPage() {
  clearFieldError('sleep-status');
  try {
    await completeCity();
    const values = readSleepPage();
    const daysRewritten = await saveSettingValues(values);
    sleepPageEdited = false;
    fillSleepPage();
    if (physiqueDataLoaded) renderHealthCharts(physiqueAsHealthEntries());
    showToast(daysRewritten === null ? 'Saved, but the logged days\' SD could not be updated' : 'Saved');
  } catch (err) {
    showFieldError('sleep-status', err.message);
  }
}

function initSleepPage() {
  registerPageShow('sleep', renderSleepPagePlan);
  onAsyncClick('sleep-save-btn', saveSleepPage);
  onAsyncClick('sleep-locate-btn', locateCity);
  sleepPageBox('city').addEventListener('input', searchCityTyped);
  sleepPageBox('city').addEventListener('change', completeCity);
  document.getElementById('setting-sleep').addEventListener('input', () => {
    sleepPageEdited = true;
    renderSleepPageHours();
  });
}
