// Small helpers several modules share: dates, range buttons, a row delete.

// The Date's local calendar date; toISOString() would go through UTC.
function isoFromDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Local midnight, not UTC, so the weekday can't land a day off.
function dateFromIso(dateStr) {
  return new Date(`${dateStr}T00:00:00`);
}

function localIso(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Local "YYYY-MM-DD HH:mm", for timestamps shown to the user.
function localTimestamp(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${isoFromDate(date)} ${hh}:${mm}`;
}

function mean(values) {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

// First date a daily range shows, or null for All.
function rangeStartDate(range, now = new Date()) {
  const d = new Date(now);
  if (range.days) d.setDate(d.getDate() - range.days);
  else if (range.months) d.setMonth(d.getMonth() - range.months);
  else return null;
  return localIso(d);
}

// The range buttons: the existing .pagination row of .btn, the current one .btn-primary.
function renderRangeButtons(containerId, ranges, activeSlug, onPick, disabled = new Set()) {
  const box = document.getElementById(containerId);
  box.innerHTML = '';
  ranges.forEach((range) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = range.slug === activeSlug ? 'btn btn-primary' : 'btn';
    btn.textContent = range.label;
    btn.setAttribute('aria-pressed', String(range.slug === activeSlug));
    btn.disabled = disabled.has(range.slug);
    btn.addEventListener('click', () => onPick(range.slug));
    box.appendChild(btn);
  });
}

// A batchUpdate request deleting one 1-based sheet row.
function sheetRowDeleteRequest(sheetId, row) {
  return { deleteDimension: { range: { sheetId, dimension: 'ROWS', startIndex: row - 1, endIndex: row } } };
}
