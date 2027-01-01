# Activity

[Docs](../README.md) › Guide

Activity is your exercise plan, as picture cards or as one table, with quick logging into today's Physique row.

## At a glance

- **Address:** `/activity/`; a group is `/activity/<group>/` and the add form `/activity/add/`.
- **Cards** (the default): one tile per Group; each group's page shows a card per exercise with its figure.
- **Table:** every activity on the Activity tab, grouped by Category then Group.
- **Cards or Table:** picked in [Setting → Display](setting.md), under **Activity Page**.
- **📝 Log:** sends ticked activities to today's Physique Workout, priced like Calculate.
- **Activity Rotation:** a copy of the Chart page's card ends the page.

## What it shows

- **Table:** a tick box, Category, Group, Activity, then Muscle Group, Load, Amount and Rest where any row uses them.
  - A line marks each change of Group.
  - **Amount:** sets × reps (`3 x 10`) or a single amount (`10000 step`, `30 min`).
  - **Row actions:** ✏️ Edit, 📋 Duplicate, 🗑️ Delete.
- **Logged today:** rows already in today's Workout are ticked and tinted green; the marks survive a reload and clear at midnight.
- **Cards:** one tile per Group (strength days, Cardio, NEAT). The Group with the most sessions still owed in Activity Rotation's range comes first; Groups with no Weekly Desired come last, then **Other**, the exercises with no Group.
- **Group page** (`/activity/<group>/`): one card per exercise.
  - **Card:** the name, then `Load · 3 x 10 · 90 sec rest`, then its figure with the muscle worked marked in red.
  - **Figure:** an animated loop or a start-and-finish still; an activity with no image keeps an empty box.

## Actions

- **📝 Log (Table):** opens today's Log form with the newly ticked lines added and the workout half of Calculate run; nothing is written until 💾 Save.
  - Free text already in today's Workout is kept; the hover says whether today already has lines.
- **➕ Add:** opens a blank activity form.
- **📝 Log (a group's page):** tap cards (or their corner tick) to pick them, then it saves them straight into today's Physique row, with an undo toast.
  - Needs a body mass on record; cards already logged today are green and can't be picked again.
  - **Rest timer:** after logging one card (its first set done), the bottom bar counts the rest down (⏱️), beeps three times (at 2, at 1, then longer and higher at zero; an Android phone vibrates with each, an iPhone lets no website do so), waits out the next set (💪, sets × reps at the usual seconds per rep), then rests again, up to the last set. Tap it to stop; it asks first.
    - It follows you between the app's pages and keeps the screen on; a reload, Paper, Privacy or Copyright ends it.
    - Several cards logged together, or one with no sets or no rest, start none.
  - **🎵 Music:** on Activity and on a group's page, plays the songs of `asset/music/` in random order, each once before any repeats; ⏸️ pauses and 🎵 goes on where it stopped.
    - It fades out for the rest timer's beeps, then back in (an iPhone mutes instead).
    - While it plays, the button follows you between the app's pages, Setting too. Paper, Privacy, Copyright, a reload or signing in again loads a new page: the song goes on from its place when you are back, on an iPhone at your first tap.
    - **Lock screen:** the song's name with previous, play/pause and next, also in the iPhone's Control Centre and on headphones. While a rest or set is counted down, the countdown shows in the name's place and the bar runs to its end. Only while the music plays: a web app has no other way onto an iPhone's lock screen.
    - It needs internet: songs aren't kept by **Works offline**.
  - **✏️** on a card opens that activity's Edit page; closing it returns to the group.
- **Activity form:** Name and Muscle Group; Category, Group and Weekly Desired; Unit, Sets x Reps and Rest; Load, Time per Unit and MET; Image.
  - **Time per Unit:** the seconds one rep or one step takes (`3 sec`; a sum such as `525/1000` works too); blank uses Setting's pace. A `sec` or `min` activity carries its own time.
  - **Image:** a path or URL, previewed under the field.
  - **🔄 Update** (Edit only): saves, then renames, retimes and reprices every logged day whose Workout used the old name.
  - **📝 Log:** logs what is typed as one line of today's workout without saving it to the catalogue.
  - **💾 Save:** saves the row.

## Rules & calculations

- **An exercise named as a Group** (`Push`): its address ends in `-exercise`, as the Group has the plain one.
- **Name is the key:** a second activity with an existing name is refused; 📋 Duplicate fills in `… (copy)` so it saves cleanly.
- **Deleting:** days already logged keep their lines but lose that MET, and stack under `Other` if recalculated.
- **Unit:** `x` reps, `sec` timed hold, `step` step count, `min` fixed duration.
- **Duration:** active time only, with no rest or transitions.
  - Each rep or step takes the activity's **Time per Unit**; without one, a rep takes `WORKOUT_REP_SEC` seconds (default 3) and steps count at `WORKOUT_STEPS_PER_MIN` (default 100).
- **Burn:** MET × body mass × active minutes × κ ÷ ε (κ and ε as in Tune); a blank MET uses 3.5.
- **Walk's MET:** also the MET Tune uses for the desired activity.
- **Weekly Desired:** sessions per week for the whole Group; blank leaves the Group out of Activity Rotation.
- **Formulas:** see [Health formulas](../reference/health-formula.md).

## Data

- **Activity tab:** Category, Group, Name, Unit, Sets x Reps + Rest (one cell), Image, MET, Muscle Group, Weight (shown as **Load**), Weekly Desired, Time per Unit.
- **Physique tab:** Workout, Duration and AEE for today's row.
- **Images:** `asset/image/activity/<slug>.gif` or `.jpg`, loaded when their group first opens.
- **Songs:** the `.mp3` and `.m4a` files in `asset/music/`; after adding or removing one, note its title, artist and source in `asset/music/CREDIT.md`, then run `node script/page.cjs`.
- **Columns in full:** see [Data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-activity-catalogue.js` | Table, cards, activity form |
| `asset/script/health-activity.js` | Log, from the table and from a group's page (`applyWorkoutLines`, `quickLogWorkoutLines`) |
| `asset/script/rest-timer.js` | Rest timer: countdown and beeps |
| `asset/script/gym-music.js` | Gym music |
| `asset/script/health-activity-estimator.js` | Active time per line and AI exercise estimates |
| `asset/script/health-chart-activity-rotation.js` | Activity Rotation card |

## Related

- [Navigation](navigation.md): the bottom bar, sidebar and addresses.
- [Log](log.md): where workouts are logged and priced.
- [Chart](chart.md): Physical Activity and Activity Rotation.
- [Insight](insight.md): the Activity mode.
