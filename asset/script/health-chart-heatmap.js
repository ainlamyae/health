// Health Chart's heatmap over the range's days (healthDateRange):
// rows are weekdays (Monday first), columns weeks, each month its own block starting in
// the next column, so a week spanning two months splits. A day's colour is
// how near its intake came to the desired one; a day with no food logged is an empty circle.

function renderHealthHeatmap(entries) {
  const grid = document.getElementById('health-heatmap');
  if (!grid) return;
  const months = document.getElementById('health-heatmap-months');

  const { from, to } = healthDateRange();
  const dates = datesInRange(from, to);

  // Calorie Balance's own profile check: without one there's no BMR to subtract.
  const heightCm = getSetting('HEIGHT_CM', null);
  const age = ageFromBirthDate(getSettingString('BIRTH_DATE', null));
  const sex = getSettingString('SEX', null);
  const canCompute = heightCm !== null && age !== null && (sex === 'male' || sex === 'female')
    && entries.some((e) => e.category === 'Body Mass' && e.amount !== null);
  const { balanceData, detailByDate } = canCompute ? energyBalanceDays(entries, dates) : { balanceData: dates.map(() => null) };
  const hasData = balanceData.some((v) => v !== null);
  const desiredIntake = hasData ? calorieDesiredSeries(entries, dates) : [];
  const hidden = legendHiddenNames('health-heatmap-legend');

  const grades = balanceData.map((v, i) => (v === null ? null : intakeGrade(detailByDate.get(dates[i]).intake, desiredIntake[i].kcal, dates[i])));

  grid.innerHTML = '';
  months.innerHTML = '';
  let col = 0;
  let monthLabel = null;
  let monthStart = 0;
  dates.forEach((iso, i) => {
    const d = dateFromIso(iso);
    const row = (d.getDay() + 6) % 7;
    // New month: the next column, then its own label.
    if (i === 0 || d.getDate() === 1) {
      col += 1;
      monthStart = col;
      monthLabel = document.createElement('span');
      monthLabel.textContent = wordDate(d, false);
      monthLabel.style.textAlign = 'center';
      months.appendChild(monthLabel);
    } else if (row === 0) {
      col += 1;
    }
    monthLabel.style.gridColumn = `${monthStart} / ${col + 1}`;
    const balance = balanceData[i];
    const cell = document.createElement('span');
    cell.style.gridColumn = String(col);
    cell.style.gridRow = String(row + 1);
    cell.textContent = String(d.getDate());
    if (balance === null) {
      cell.title = `${shortYearDate(iso)}: no calories logged`;
    } else {
      const { intake } = detailByDate.get(iso);
      const desiredKcal = desiredIntake[i].kcal;
      const grade = grades[i];
      if (!hidden.has(grade.name)) {
        cell.className = 'heat-graded';
        cell.style.background = grade.color;
        cell.style.color = readableTextOn(grade.color);
      }
      const pct = Math.round((intake / desiredKcal - 1) * 100);
      const off = pct ? `${Math.abs(pct)}% ${pct < 0 ? 'under' : 'over'}` : 'on it';
      // Sign only on negatives, as every chart hover.
      cell.title = withCommas(`${shortYearDate(iso)}: ${intake} of ${Math.round(desiredKcal)} kcal desired, ${off} · ${grade.name}\nBalance: ${Math.round(balance)} kcal`);
    }
    grid.appendChild(cell);
  });
  const weeks = Math.max(1, col);
  grid.style.setProperty('--weeks', String(weeks));
  months.style.setProperty('--weeks', String(weeks));
  const scroll = document.getElementById('health-heatmap-scroll');
  scroll.scrollLeft = scroll.scrollWidth;

  // Clicking an entry empties its days.
  renderToggleLegend('health-heatmap-legend', !hasData ? [] : intakeLegend(grades), () => renderHealthHeatmap(entries));
}
