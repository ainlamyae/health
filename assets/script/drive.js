const ACTIVE_SHEET_STORAGE_KEY = 'health_spreadsheet_id';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';

let gapiReadyPromise = null;

function getActiveSpreadsheetId() {
  return localStorage.getItem(ACTIVE_SHEET_STORAGE_KEY);
}

function setActiveSpreadsheetId(id) {
  localStorage.setItem(ACTIVE_SHEET_STORAGE_KEY, id);
}

function clearActiveSpreadsheetId() {
  localStorage.removeItem(ACTIVE_SHEET_STORAGE_KEY);
}

// A new spreadsheet in the user's own Drive: the app's tabs, starter foods, exercises
// and setting names (assets/data/starter.json). One request, so it's all made or none
// is; drive.file covers a file the app creates.
async function createSpreadsheet() {
  const starter = await fetch('assets/data/starter.json', { cache: 'no-cache' });
  if (!starter.ok) throw new Error(`starter.json returned ${starter.status}`);
  const tabs = await starter.json();
  const cell = (value) => {
    if (value === '' || value === null) return {};
    return { userEnteredValue: typeof value === 'number' ? { numberValue: value } : { stringValue: value } };
  };
  const res = await fetch(SHEETS_API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getAccessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: { title: 'Health' },
      sheets: tabs.map(({ tab, rows }) => ({
        properties: { title: CONFIG.SHEETS[tab], gridProperties: { rowCount: Math.max(1000, rows.length + 100), columnCount: 26, frozenRowCount: 1 } },
        data: [{ rowData: rows.map((row) => ({ values: row.map(cell) })) }],
      })),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error?.message || `Sheets API error ${res.status}`);
  setActiveSpreadsheetId(body.spreadsheetId);
}

// Google's picker, loaded the first time it is needed.
function loadGapiPicker() {
  if (gapiReadyPromise) return gapiReadyPromise;

  gapiReadyPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.onload = () => gapi.load('picker', { callback: resolve, onerror: reject });
    script.onerror = () => {
      gapiReadyPromise = null; // the next try loads it again
      script.remove();
      reject(new Error("Couldn't load Google's file picker. Check your connection."));
    };
    document.head.appendChild(script);
  });

  return gapiReadyPromise;
}

// A Picker of Sheets files. Picking a file is what grants the drive.file token
// access to it.
async function pickSpreadsheet() {
  await loadGapiPicker();

  return new Promise((resolve, reject) => {
    const view = new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS)
      .setMode(google.picker.DocsViewMode.LIST)
      .setIncludeFolders(true);

    const picker = new google.picker.PickerBuilder()
      .setOAuthToken(getAccessToken())
      .setDeveloperKey(CONFIG.PICKER_API_KEY)
      // The client id's leading number is the Cloud project number.
      .setAppId(CONFIG.CLIENT_ID.split('-')[0])
      .addView(view)
      .setCallback((data) => {
        if (data.action === google.picker.Action.PICKED) {
          const fileId = data.docs[0].id;
          setActiveSpreadsheetId(fileId);
          resolve(fileId);
        } else if (data.action === google.picker.Action.CANCEL) {
          reject(new Error('cancelled'));
        }
      })
      .build();

    picker.setVisible(true);
  });
}

// A Drive API call on the active spreadsheet's file; throws on a non-2xx.
async function driveFileRequest(suffix, init = {}) {
  const res = await fetch(`${DRIVE_FILES_API}/${getActiveSpreadsheetId()}${suffix}`, {
    ...init,
    headers: { Authorization: `Bearer ${getAccessToken()}`, ...init.headers },
  });
  if (!res.ok) throw new Error(`Drive API error ${res.status}`);
  return res;
}

// The spreadsheet's Drive filename, not a tab name. drive.file already covers
// metadata writes on a picked file.
async function getActiveSpreadsheetName() {
  const res = await driveFileRequest('?fields=name');
  return (await res.json()).name;
}

async function renameActiveSpreadsheet(name) {
  await driveFileRequest('', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
}
