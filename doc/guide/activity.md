# Activity

[Docs](../README.md) › Guide

Activity is your exercise plan, as picture cards, with quick logging into today's Physique row.

## At a glance

- **Address:** `/activity/`; a group is `/activity/<group>/` and the add form `/activity/add/`.
- **Cards:** one tile per Group; each group's page shows a card per exercise with its figure.
- **The whole plan as one table**, to edit it: [Setting → Activity](setting.md), `/setting/activity/`.
- **📝 Log:** sends ticked activities to today's Physique Workout, priced like Calculate, each with the **Load** it has now.
- **Activity Rotation:** a copy of the Chart page's card ends the page.

## What it shows

- **Cards:** one icon per Group, like the home page's: 🏊 Cardio, 🧲 Pull, 🫸 Push, 🚶 NEAT, a dumbbell for Dumbbell, 🦵 Leg, 🧗 Bodyweight, and 💪 for any other name. The Group with the most sessions still owed in Activity Rotation's range comes first; Groups with no Weekly Desired come last, then **Other**, the exercises with no Group.
- **Group page** (`/activity/<group>/`): one card per exercise.
  - **Card:** the name, then `Load · 3 x 10 · 90 sec rest`, then its figure with the muscle worked marked in red.
  - **Trend:** under that, a line of the last 3 months and the change from its first day to its last: `+4kg in 6 weeks` (green), `same for 6 weeks` (grey), `-2kg in 3 weeks` (orange).
    - It is the heaviest Load of each day; less help from a machine is a gain (`15lb less help in 2 months`). An activity without a Load has its reps, steps or time instead, each week's days averaged once they span two weeks; under 5% of change reads `about the same for 3 months`.
    - It shows from two days with something to compare; a day logged with no Load doesn't count for an activity that has one.
  - **Logged today:** a card already in today's Workout is green, until its Load changes; the marks survive a reload and clear at midnight.
  - **Figure:** an animated loop or a start-and-finish still; an activity with no image keeps an empty box.

## Actions

- **➕ Add:** opens a blank activity form.
- **📝 Log (a group's page):** tap cards (or their corner tick) to pick them, then it saves them straight into today's Physique row, with an undo toast.
  - Needs a body mass on record; cards already logged today are green and can't be picked again.
  - **Rest timer:** after logging one card (its first set done), the bottom bar counts the rest down (⏱️), beeps three times (at 2, at 1, then longer and higher at zero; an Android phone vibrates with each, an iPhone lets no website do so), waits out the next set (💪, sets × reps at the usual seconds per rep), then rests again, up to the last set. Tap it to stop; it asks first.
    - It follows you between the app's pages and keeps the screen on, Paper, Privacy and Copyright too; a reload ends it.
    - Several cards logged together, or one with no sets or no rest, start none.
  - **🎵 Music:** on Activity and on a group's page, plays the songs of `asset/music/` in random order, each once before any repeats; ⏸️ pauses and 🎵 goes on where it stopped.
    - It fades out for the rest timer's beeps, then back in (an iPhone mutes instead).
    - While it plays, the button follows you between the app's pages, Setting, Paper, Privacy and Copyright too. A reload or signing in again loads a new page: the song goes on from its place when you are back, on an iPhone at your first tap.
    - **Lock screen:** the song's name with previous, play/pause and next, also in the iPhone's Control Centre and on headphones. While a rest or set is counted down, the countdown shows in the name's place and the bar runs to its end. Only while the music plays: a web app has no other way onto an iPhone's lock screen.
    - It needs internet: songs aren't kept by **Works offline**.
  - **✏️** on a card opens that activity's Edit page; closing it returns to the group.
- **Activity form:** Name and Muscle Group; Category, Group and Weekly Desired; Unit, Sets x Reps and Rest; Load and Load Counts As; Time per Unit and MET; Image.
  - **Load:** the weight you use now, `110 lb` or `20kg`; minus is help from the machine (`-40 lb`), blank is none. With no unit, it takes the one most of your loads are in.
  - **Load Counts As:** **Each side** when the number is one dumbbell or one side's plates, **Total** for all of it. Blank is each side for dumbbells, total for the rest.
  - **Time per Unit:** the seconds one rep or one step takes (`3 sec`; a sum such as `525/1000` works too); blank uses Setting's pace. A `sec` or `min` activity carries its own time.
  - **Image:** a path or URL, previewed under the field.
  - **🔄 Update** (Edit only): saves, then renames, retimes and reprices every logged day whose Workout used the old name.
  - **📝 Log:** opens today's Log form with what is typed added as one line, without saving it to the catalogue; nothing is written until 💾 Save. Not there when the form is opened from Setting.
  - **💾 Save:** saves the row.

## Rules & calculations

- **An exercise named as a Group** (`Push`): its address ends in `-exercise`, as the Group has the plain one.
- **Name is the key:** a second activity with an existing name is refused; 📋 Duplicate fills in `… (copy)` so it saves cleanly.
- **A day keeps its load:** 📝 copies the activity's Load onto the day's line (`30x Leg Press @+110lb`); changing Load, or 🔄 Update, never alters a day already logged.
- **Two loads in one day:** change Load, then log the activity again; both lines stay.
- **Load and burn:** the load doesn't change the calories.
- **One name per machine:** 100 lb on two machines isn't the same load.
- **Deleting:** days already logged keep their lines but lose that MET, and stack under `Other` if recalculated.
- **Unit:** `x` reps, `sec` timed hold, `step` step count, `min` fixed duration.
- **Duration:** active time only, with no rest or transitions.
  - Each rep or step takes the activity's **Time per Unit**; without one, a rep takes `WORKOUT_REP_SEC` seconds (default 3) and steps count at `WORKOUT_STEPS_PER_MIN` (default 100).
- **Burn:** MET × body mass × active minutes × κ ÷ ε (κ and ε as in Plan); a blank MET uses 3.5.
- **Walk's MET:** also the MET Plan uses for the desired activity.
- **Weekly Desired:** sessions per week for the whole Group; blank leaves the Group out of Activity Rotation.
- **Formulas:** see [Health formulas](../reference/health-formula.md).

## Data

- **Activity tab:** Category, Group, Name, Unit, Sets x Reps + Rest (one cell), Image, MET, Muscle Group, Weight (shown as **Load**), Weekly Desired, Time per Unit, Load Counts As.
- **Physique tab:** Workout, Duration and AEE for today's row.
- **Images:** `asset/image/activity/<slug>.gif` or `.jpg`, loaded when their group first opens.
- **Songs:** the `.mp3` and `.m4a` files in `asset/music/`; after adding or removing one, note its title, artist and source in `asset/music/CREDIT.md`, then run `node script/page.cjs`.
- **Columns in full:** see [Data model](../reference/data-model.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-activity-catalogue.js` | Cards and their trend (`activityTrend`), activity form, Setting's table |
| `asset/script/health-activity.js` | Log, from the activity form and from a group's page (`applyWorkoutLines`, `quickLogWorkoutLines`) |
| `asset/script/rest-timer.js` | Rest timer: countdown and beeps |
| `asset/script/gym-music.js` | Gym music |
| `asset/script/health-activity-estimator.js` | Active time per line and AI exercise estimates |
| `asset/script/health-chart-activity-rotation.js` | Activity Rotation card |

## Related

- [Navigation](navigation.md): the bottom bar, sidebar and addresses.
- [Log](log.md): where workouts are logged and priced.
- [Chart](chart.md): Physical Activity and Activity Rotation.
- [Insight](insight.md): the Activity mode.
