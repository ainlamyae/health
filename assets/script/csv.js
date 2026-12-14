// Settings → Export Physique: every logged day as CSV.

const PHYSIQUE_CSV_COLUMNS = [
  ['Date', 'date'], ['Body Mass', 'bodyMass'], ['Bed', 'bedtime'], ['Wake', 'wakeTime'], ['Sleep (hr)', 'sleep'],
  ['Deprivation (kcal)', 'deprivation'], ['TEI', 'caloriesIn'], ['Protein (g)', 'proteinIn'], ['Dietary Fiber (g)', 'fiber'],
  ['Fat (g)', 'fat'], ['Carbohydrate (g)', 'carbohydrate'], ['TEF', 'tef'], ['Workout', 'workout'], ['Duration (min)', 'duration'], ['AEE', 'caloriesOut'],
];

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

// Downloads in-memory text through a throwaway <a> on an object URL.
function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

// Downloads `records` by date as `<prefix>-<today>.csv`, or alerts `emptyMessage`.
function downloadRecordsCsv(prefix, columns, records, emptyMessage) {
  const rows = records
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((record) => columns.map(([, key]) => record[key]));

  if (rows.length === 0) {
    alert(emptyMessage);
    return;
  }

  const csv = [columns.map(([header]) => header), ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
  downloadTextFile(`${prefix}-${isoFromDate(new Date())}.csv`, csv, 'text/csv;charset=utf-8;');
}

async function exportPhysiqueCSV() {
  if (!confirm('Export every Physique day to CSV?')) return;
  // Health's data, read on demand when it isn't loaded, as on the Settings page.
  if (!physiqueDataLoaded) {
    await initActivities();
    await initPhysique();
  }
  downloadRecordsCsv('physique', PHYSIQUE_CSV_COLUMNS, allPhysiqueEntries.filter((p) => p.date), 'No Physique days to export.');
}

function initCsvControls() {
  onAsyncClick('export-physique-btn', exportPhysiqueCSV);
}
