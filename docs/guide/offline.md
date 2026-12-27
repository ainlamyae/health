# Works offline

[Docs](../README.md) › Guide

Open Health and save a day without internet; it reaches your sheet when you are connected again.

## At a glance

- **Turn it on:** your avatar → **Works offline**, under Clear cache. It is off until you do, and set per device.
- **Needs internet once:** turning it on downloads the app's files and a copy of your sheet.
- **What you can save:** a dated Physique day, new or edited. Everything else can be read, not changed.
- **Never overwrites newer data:** a day changed in your sheet meanwhile waits for you to choose.

## Without internet

- **What you see:** your sheet as this device last read it; the menu shows `Offline copy of` and its time.
- **💾 Save:** keeps the day on this device and says so. Saving it again replaces the waiting one.
- **The menu counts them:** `2 days waiting to be sent`; click it for the list.
- **Needs a connection:** Patterns, a day's date change, deleting, Nutrition, Activity and Settings changes, photo scan, AI and USDA.

## Back online

The app notices by itself, reads your sheet again and sends each waiting day, oldest first.

| Your sheet's version of the day | What happens |
|---|---|
| As it was when you opened the day | Your version is saved |
| Already the same as yours | Nothing is written; the day is done |
| Changed, added or deleted meanwhile | Nothing is written; **Offline Days** opens |

- **Report:** a message names the days that were sent, or says why one couldn't be; that one is tried again.
- **Offline Days:** shows each field that differs, this device's beside your sheet's.
  - **Keep the sheet's:** drops this device's version (↩️ brings it back).
  - **Use this device's:** saves it, unless the sheet changed again since; then you see the new version first.
- **Signed out meanwhile:** the days wait until you sign in.
- **Open forms:** the app reloads only after you close them.

## Turning it off

- **The switch:** removes the app's files and the copy of your sheet from the device. It stays on while a day waits to be sent.
- **Sign out:** does the same, and asks first if a day hasn't been sent.
- **Clear cache:** keeps the waiting days; it needs a connection while Works offline is on.

## Data

- **On the device:** the four tabs, the tab list and the waiting days. API keys are left out of the copy.
- **On a shared computer:** leave it off, or sign out when you finish.
- **The browser may clear it:** a browser short of space, or one clearing site data, can remove the copy and any waiting day. Connect soon after saving offline.

## Code

| File | Role |
|---|---|
| `assets/script/offline.js` | The switch, the copy, waiting days, sending, conflicts |
| `sw.js` | Serves the app's kept files without internet |

## Related

- [Physique](physique.md): the day's form.
- [Data access](../development/data-access.md): how reads and writes use the copy.
