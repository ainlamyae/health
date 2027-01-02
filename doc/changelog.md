# Changelog

[← Back to README](../README.md)

Every commit, newest first, with the version it produced (see [Versioning](../README.md#versioning)); major and minor releases in bold. Rewritten on every commit by the post-commit hook (`script/version.cjs`); the newest row reads *(this commit)* until the next commit fills in its id.

| Commit | Version | Changes |
|---|---|---|
| (this commit) | 13.23.20 | chore(cache): raise the file version to 87 |
| `d36c034` | 13.23.19 | test: cover the Range rows and the heartbeat line |
| `f29295b` | 13.23.18 | style(meal): remove the number from the meal cards |
| `62990bc` | 13.23.17 | fix(motion): keep a short heartbeat line from failing |
| `7505204` | 13.23.16 | fix(log): fit the day's figures on a phone without scrolling |
| `d495bf5` | 13.23.15 | style(range): keep every Range row on one line |
| `3031f49` | 13.23.14 | chore(cache): raise the file version to 86 |
| `785f0de` | 13.23.13 | docs(guide): write D with the signs shown on screen |
| `a60b77e` | 13.23.12 | fix(home): hide the Progress bubble without a reading |
| `0ae188c` | 13.23.11 | fix(home): show sample rows in Micronutrient Gaps before sign-in |
| `ce8ddf5` | 13.23.10 | fix(home): show the Sleep card's rows before sign-in |
| `6c3238c` | 13.23.9 | chore(cache): raise the file version to 85 |
| `b1c08cd` | 13.23.8 | docs(reference): define the signs shown on screen |
| `314c2b4` | 13.23.7 | docs(guide): describe the signs, unsaved fields and Display's lists |
| `ead8058` | 13.23.6 | test: cover unsaved fields, the signs and the new home layout |
| `04b2c9f` | 13.23.5 | fix(home): keep the cards inside a narrow screen |
| `acd5f3d` | 13.23.4 | style(font): use Apple's font, and Inter elsewhere |
| `9571d6b` | 13.23.3 | fix(plan): never cut intake below the healthy mass on Maintenance |
| `e6480c3` | 13.23.2 | fix(energy): show AEE and TEF as negative across the app |
| `7e103fe` | 13.23.1 | fix(plan): sign the changes and the energy figures |
| `827907e` | **13.23.0** | feat(micronutrient): pick a single day in the Range card |
| `2c5aae5` | **13.22.0** | feat(form): mark unsaved fields in yellow |
| `e142eaf` | **13.21.0** | feat(display): list every button of the bottom bars |
| `4d3861c` | **13.20.0** | feat(home): merge Body Mass into the Progress card |
| `a2b3dad` | **13.19.0** | feat(display): order the icons among the home page's cards |
| `11cc011` | **13.18.0** | feat(nav): move Setting to the breadcrumb's right end |
| `168a483` | 13.17.10 | fix(serve): keep the browser from storing local files |
| `494755b` | 13.17.9 | chore(cache): raise the file version to 84 |
| `c20086e` | 13.17.8 | style(chart): round the bars and the donut slices |
| `3ed67a4` | 13.17.7 | style(chart): remove the grid lines and flatten the dates |
| `bda62a2` | 13.17.6 | chore(cache): raise the file version to 83 |
| `b4413b6` | 13.17.5 | docs(reference): define τ and the day's activity figures |
| `5b5995c` | 13.17.4 | docs(guide): describe the Activity bars and the new labels |
| `463137d` | 13.17.3 | test: cover the Activity bars and the new labels |
| `96f16ab` | 13.17.2 | fix(sleep): call the hours slept Length, as Plan does |
| `8815701` | 13.17.1 | fix(log): head the Workout's minutes and burn τ and AEE |
| `4dbb0f0` | **13.17.0** | feat(home): show the day's activity against its desired figures |
| `3a4456b` | 13.16.6 | chore(cache): raise the file version to 82 |
| `fa27e64` | 13.16.5 | docs: bring the README and the test list up to date |
| `5076959` | 13.16.4 | docs(reference): list which card holds each of the day's figures |
| `e1ff648` | 13.16.3 | docs(guide): describe the new home cards and the Log's Day card |
| `521a609` | 13.16.2 | test(log): cover the Day card's figures and the Estimation card |
| `cffa628` | 13.16.1 | test(home): cover the Estimation card, the card layout and BMI |
| `c98cddd` | **13.16.0** | feat(log): show the average, its change and BMI in the Day card |
| `453fa87` | **13.15.0** | feat(home): place Activity beside Sleep, above Estimation |
| `8df86de` | **13.14.0** | feat(home): turn the Summary card into Estimation |
| `d2bbfe5` | **13.13.0** | feat(home): show BMI on the Progress card |
| `9a57d69` | **13.12.0** | feat(home): set TEI and TEF apart from the macros with a line |
| `f36a6db` | **13.11.0** | feat(home): label the day's calories TEI |
| `1a8955d` | 13.10.12 | fix(plan): name each figure by what its abbreviation stands for |
| `ed98fdc` | 13.10.11 | chore(cache): raise the file version to 81 |
| `e2513e2` | 13.10.10 | docs: bring the README and the test list up to date |
| `c7c7888` | 13.10.9 | docs: define the days in the band in the guide and the reference |
| `f40b01d` | 13.10.8 | test(progress): check that the card has one text size |
| `888ac2f` | 13.10.7 | test(progress): cover the days in the band |
| `6a75187` | 13.10.6 | fix(home): count the days the average has been in the band |
| `cc86846` | 13.10.5 | fix(home): give the Progress card one text size |
| `434e67f` | 13.10.4 | chore(cache): raise the file version to 80 |
| `33eb970` | 13.10.3 | docs: mention the Log's marks in the README and the development notes |
| `79641fd` | 13.10.2 | docs(guide): describe the marks on the Log form's bars |
| `0de48f1` | 13.10.1 | test(log): check the marks on the bars against the Summary |
| `e6e345d` | **13.10.0** | feat(log): mark each bar as met, partly met, still to go or missed |
| `7c73578` | 13.9.3 | chore(cache): raise the file version to 79 |
| `8ea04fa` | 13.9.2 | docs(guide): describe the sleep window in decimal hours |
| `d6fae6c` | 13.9.1 | test(sleep): expect the window in decimal hours |
| `28d9aef` | **13.9.0** | feat(sleep): show the sleep window in decimal hours |
| `a34bbed` | 13.8.7 | chore(cache): raise the file version to 78 |
| `1d18463` | 13.8.6 | docs: bring the README and the development notes up to date |
| `7d74b54` | 13.8.5 | docs(guide): describe a meal's micronutrient card |
| `45d2e7f` | 13.8.4 | docs(guide): describe the trend on the exercise cards |
| `bfd6519` | 13.8.3 | test(meal): cover the micronutrient card and the hidden Day card |
| `fb75629` | 13.8.2 | test(activity): cover the trend on the exercise cards |
| `271e423` | 13.8.1 | test(home): expect Sleep first among the home cards |
| `386a6a2` | **13.8.0** | feat(meal): remove the micronutrient button from the cards |
| `66b4bdd` | **13.7.0** | feat(meal): show how rich a meal is in micronutrients |
| `14e67fc` | 13.6.1 | fix(meal): hide the empty Day card on a meal |
| `cf384f5` | **13.6.0** | feat(activity): show how each exercise is going on its card |
| `f0326f3` | 13.5.6 | chore(cache): raise the file version to 77 |
| `bbf2af9` | 13.5.5 | test(phone): check the rows against the box at narrow widths |
| `738eaea` | 13.5.4 | fix(log): keep each ingredient on its own row on iPhone |
| `b84293c` | 13.5.3 | chore(cache): raise the file version to 76 |
| `c0173b4` | 13.5.2 | docs(guide): describe the maintenance band bar |
| `40c2922` | 13.5.1 | test(progress): cover the maintenance band bar |
| `51e82eb` | **13.5.0** | feat(home): draw the maintenance band as one labelled bar |
| `6e9ea6b` | 13.4.1 | chore(cache): raise the file version to 75 |
| `00c0554` | **13.4.0** | feat(home): show the days in the phase on the Maintenance bar |
| `adc7271` | 13.3.4 | docs: bring the README and the development notes up to date |
| `6a969f0` | 13.3.3 | docs(reference): add the sleep row, the city and the Sleep page |
| `205d7e5` | 13.3.2 | docs(guide): explain Setting → Sleep and the new home cards |
| `7e0d434` | 13.3.1 | test: cover sleep, the home cards and the desired activity |
| `528e790` | **13.3.0** | feat(activity): edit the desired activity in Setting |
| `61ab1a7` | **13.2.0** | feat(home): put Sleep first and Summary on the right |
| `ad4f69a` | **13.1.0** | feat(sleep): show the night as bars on the Log and the home page |
| `6c880dd` | 13.0.1 | fix(setting): refuse a save that would drop a phase |
| `e117521` | **13.0.0** | feat!: set the desired sleep on a page of its own |
| `404655e` | 12.1.7 | fix(log): give the cards of the day form one gap |
| `503eefb` | 12.1.6 | refactor(plan): rename Tune to Plan in the code and the docs |
| `57affc0` | 12.1.5 | chore(cache): raise the file version to 74 |
| `a40475e` | 12.1.4 | docs(versioning): list what versions 8 to 12 brought |
| `57b675f` | 12.1.3 | docs(reference): add the load format and the Load Counts As column |
| `c208801` | 12.1.2 | docs(guide): explain loads in Activity and Log |
| `3ddc310` | 12.1.1 | test: cover recording, merging and showing loads |
| `7885ede` | **12.1.0** | feat(ui): show a Load column on the Workout card |
| `771b4f3` | **12.0.0** | feat!: record the load of each Workout line |
| `be3b46e` | **11.39.0** | feat(activity): add Load Counts As to the activity form |
| `40b307c` | 11.38.6 | fix(activity): keep unread Workout lines when logging from a card |
| `7ecc7da` | 11.38.5 | chore(cache): raise the file version to 73 |
| `f129679` | 11.38.4 | docs: bring the README and the docs index up to date |
| `e6aacb3` | 11.38.3 | docs(reference): add the line sheet, shared bars and test notes |
| `f5ff2dd` | 11.38.2 | docs(guide): describe the new Log cards, home bars and chart legend |
| `0a581fb` | 11.38.1 | test: cover the line-by-line Log, the shared bars and the chart legend |
| `20b1efa` | **11.38.0** | feat(chart): drop the intake grades from Caloric Intake's legend |
| `cee6382` | 11.37.1 | fix(log): total the day from its saved figures, as the home page does |
| `ba44960` | **11.37.0** | feat(home): turn the Macronutrient card into the Log's Consumption bars |
| `05ed877` | **11.36.0** | feat(log): show each line's figures beside it, yellow until calculated |
| `2a194cc` | 11.35.6 | chore(cache): raise the file version to 72 |
| `843e0e5` | 11.35.5 | docs: bring the README and the docs index up to date |
| `decbdf2` | 11.35.4 | docs(development): update the architecture, structure and test notes |
| `a3ca9bf` | 11.35.3 | docs(reference): update the formulas, design system and conventions |
| `f7c4438` | 11.35.2 | docs(guide): describe Plan, Setting's Activity page and the new grades |
| `e9e443b` | 11.35.1 | test: cover the new pages, icons, bars and intake grades |
| `f19f65c` | **11.35.0** | feat(ui): give Activity's groups and Insight's modes home-style icons |
| `995943c` | **11.34.0** | feat(activity): always show cards, and edit the plan in Setting |
| `c23ff9d` | **11.33.0** | feat(setting): rename Tune to Plan |
| `3e548e7` | **11.32.0** | feat(nav): keep the music playing on Paper, Privacy and Copyright |
| `94d181f` | **11.31.0** | feat(insight): remove the Protein mode, which Food covers |
| `4c8e822` | **11.30.0** | feat(log): show the day's desired ranges as bars on a phone |
| `ec7a8d8` | 11.29.1 | style(chart): draw the Daily Progress days as circles |
| `57825d9` | **11.29.0** | feat(chart): grade a day's intake the same way on every page |
| `c8d1077` | **11.28.0** | feat(ui): separate thousands with commas |
| `b4ffbff` | 11.27.3 | style(field): use one 13px size for every field, on phones too |
| `4cfb991` | 11.27.2 | style(type): give every digit the same width |
| `15634a5` | 11.27.1 | chore(cache): raise the file version to 71 |
| `5b5df85` | **11.27.0** | feat(home): count weeks in range instead of a daily streak |
| `baeed8a` | 11.26.5 | docs: note that the rest timer asks before it stops |
| `68bb296` | 11.26.4 | chore(cache): raise the file version to 70 |
| `c1475fb` | 11.26.3 | fix(activity): ask before a tap stops the rest countdown |
| `0756543` | 11.26.2 | docs: describe the new bars, targets and icon rows in the README |
| `d78bea8` | 11.26.1 | test: cover the verdicts, nutrient bars, targets and icon rows |
| `449cdca` | **11.26.0** | feat(log): compare every day with its own targets |
| `77640ee` | **11.25.0** | feat(log): put the day, consumption and workout on one card |
| `b775e0d` | **11.24.0** | feat(insight): colour the average row of the Food table |
| `25f0c0e` | **11.23.0** | feat(home): show macronutrients on bars with their desired range |
| `ca15ae0` | **11.22.0** | feat(micronutrient): show each nutrient on a bar against its ideal |
| `9350421` | **11.21.0** | feat(dri): set the share of a minimum below which a nutrient is low |
| `1d991cd` | **11.20.0** | feat(chart): mark a finished day eaten too low |
| `d2066bf` | **11.19.0** | feat(home): judge body mass by pace and intake within its tolerance |
| `6ccbd72` | **11.18.0** | feat(log): celebrate the rolling average, not one reading |
| `007538d` | **11.17.0** | feat(home): draw progress in a calm blue |
| `e8d7d49` | 11.16.1 | fix(style): make green, red, orange and muted text readable |
| `849b9dc` | **11.16.0** | feat(home): say Today on the Log tile until the day is logged |
| `72f4e3d` | **11.15.0** | feat(display): choose how many icons a row the home page shows |
| `483bf22` | 11.14.1 | chore(cache): raise the file version to 69 |
| `d6ea1d9` | **11.14.0** | feat(paper): redraw the case-study figures from every day |
| `505eb15` | **11.13.0** | feat(paper): add a section on phases and extend the case study |
| `be2618e` | **11.12.0** | feat(paper): show page numbers and links in the references |
| `43eea79` | 11.11.2 | fix(paper): hide the phase history in the interactive calculator |
| `c385133` | 11.11.1 | test: cover the phase colours and the adaptation restart |
| `b36ab66` | **11.11.0** | feat(home): colour each phase's healthy body mass by its goal |
| `9869cc2` | 11.10.2 | fix(tune): start metabolic adaptation over with each phase |
| `b91da33` | 11.10.1 | fix(tune): count the thermic effect of food in the forecast's rate |
| `4c59790` | **11.10.0** | feat(dri): let a cleared minimum or maximum stay off |
| `b79b9af` | 11.9.3 | chore(cache): raise the file version to 68 |
| `5533bd5` | 11.9.2 | docs: describe phases, Time per Unit, lock-screen controls and Insight by phase |
| `b258010` | 11.9.1 | test: cover phases, Time per Unit, lock-screen controls and the sidebar |
| `317ef1d` | **11.9.0** | feat(insight): tell the AI the current phase and any earlier one in range |
| `14f918b` | **11.8.0** | feat(nav): list every page's child pages in the sidebar |
| `1d03ea5` | **11.7.0** | feat(activity): control the gym music and show the countdown on the lock screen |
| `785927b` | **11.6.0** | feat(nav): move between Health and Setting without a page load |
| `22b9eb0` | **11.5.0** | feat(activity): add a Time per Unit to each activity |
| `25ae8d0` | 11.4.1 | style(activity): reorder the activity form's fields |
| `0ce1593` | **11.4.0** | feat(home): draw each phase's healthy body mass on the Body Mass card |
| `90db323` | **11.3.0** | feat(home): show only the rolling average on the Progress bubble |
| `46bb024` | **11.2.0** | feat(tune): type the calories of activity or digestion |
| `fdf74e0` | 11.1.5 | fix(dri): give a kept macronutrient entry its phase's own grams |
| `925f233` | 11.1.4 | refactor(sheet): stop translating old column, setting and image names |
| `1dda55b` | 11.1.3 | refactor(tune): call each dated plan a phase |
| `e8a3ac2` | 11.1.2 | docs: describe the maintenance band in the Today guide |
| `cd6d32b` | 11.1.1 | test: cover the maintenance band on the Progress card |
| `c994f7e` | **11.1.0** | feat(home): show the maintenance band on the Progress card |
| `76d2791` | 11.0.4 | fix(home): centre the Progress bubble on its reading |
| `9305909` | 11.0.3 | chore(cache): raise the file version to 67 |
| `77fa2dd` | 11.0.2 | docs: describe the Meal page |
| `1392e0e` | 11.0.1 | test: cover the Meal page |
| `ef7ccc0` | **11.0.0** | feat!: add a Meal page for prepared food |
| `7d36dde` | 10.3.9 | style(pantry): use a basket as the page's icon |
| `c161453` | 10.3.8 | refactor(log): draw a breakdown's rows and total in one function |
| `c4c0088` | 10.3.7 | fix(tune): leave the macronutrients out of the save message |
| `f40e08e` | 10.3.6 | chore(cache): raise the file version to 66 |
| `4c77aa6` | 10.3.5 | docs: describe the goal history and the merged settings |
| `17b135d` | 10.3.4 | test: cover the goal history and the merged settings |
| `bd7fd42` | 10.3.3 | fix(home): drop the Body Mass card's popup text |
| `7d7faf3` | 10.3.2 | fix(tune): show the adaptation rows on Fat loss only |
| `4e525c8` | 10.3.1 | fix(tune): open on the saved activity, sleep and TEF |
| `0590506` | **10.3.0** | feat(home): name the goal on the Progress card |
| `268ff14` | **10.2.0** | feat(tune): set your own weekly change in every goal |
| `a673bfd` | **10.1.0** | feat(setting): keep the profile and the AI settings in one row each |
| `6801255` | **10.0.0** | feat!: keep a history of goals by start date |
| `7ea2267` | **9.36.0** | feat(nav): rename the Nutrition page to Pantry |
| `be5131c` | 9.35.7 | chore(cache): raise the file version to 65 |
| `9af2f06` | 9.35.6 | docs: describe the new addresses, Display, gym music and page loading |
| `0e69007` | 9.35.5 | test: cover the new pages, goals, music, copyright page and tab copy |
| `6f4ee58` | 9.35.4 | fix(ui): keep the breadcrumb one colour |
| `57e84f6` | 9.35.3 | docs(license): add a copyright page and exclude the work of others |
| `c85ed82` | 9.35.2 | perf(motion): draw the heartbeat once and rest it when idle |
| `78cb233` | 9.35.1 | perf: open pages at once from a copy kept in the tab |
| `1c986b8` | **9.35.0** | feat(activity): play gym music in random order |
| `fb4a7cf` | **9.34.0** | feat(activity): count down each rest with three beeps and vibration |
| `acf44fd` | **9.33.0** | feat(activity): merge Workouts into the Activity page |
| `1b44cbe` | **9.32.0** | feat(setting): add a Display page for the theme and layout |
| `609a2dd` | **9.31.0** | feat(home): show the last year's body mass on a card |
| `4142595` | **9.30.0** | feat(nav): give every page its own address from one page list |
| `5870d48` | 9.29.2 | fix(nutrition): correct the units of fluoride and vitamin E |
| `c7a1079` | 9.29.1 | fix(home): word the Progress card for each goal |
| `ae3bf06` | **9.29.0** | feat(tune): plan each goal by its own rate and rules |
| `449a9c4` | 9.28.5 | refactor(tune): remove the average BMR |
| `f0f6cb4` | 9.28.4 | refactor: use singular names for every folder and file |
| `b0dff22` | 9.28.3 | chore(cache): raise the file version to 64 |
| `73e301f` | 9.28.2 | docs: describe the new pages, navigation, messages and BMR limit |
| `5e66fad` | 9.28.1 | test: cover the new pages, sidebar, rest timer, BMR limit and load cost |
| `e654d15` | **9.28.0** | feat(tune): add a limit on the calibrated BMR |
| `3ec0846` | 9.27.2 | perf(settings): write a save in a single request |
| `60ccec6` | 9.27.1 | perf: build each page when it opens and read the sheet in one request |
| `1a592b3` | **9.27.0** | feat(settings): name Dietary Reference Intakes in full |
| `f94aa43` | **9.26.0** | feat(ui): show every message in one place under the breadcrumb |
| `ef550c4` | 9.25.1 | fix(home): keep the Progress bubble inside its card |
| `559c354` | **9.25.0** | feat(nav): list child pages in the sidebar and keep one app icon |
| `00014ba` | **9.24.0** | feat(home): lead with the icons and Progress, and Physique after Paper |
| `e66b82a` | **9.23.0** | feat(physique): place Chart, Micronutrients and Insight under Physique |
| `4af877e` | **9.22.0** | feat(settings): move the AI settings to a page of their own |
| `99c1530` | **9.21.0** | feat(activity): time the rest between sets after logging a workout |
| `536f3d7` | 9.20.2 | perf(motion): draw the heartbeat and sign-in glow at a lower cost |
| `f904757` | 9.20.1 | fix(motion): hold the old page until the next one is built |
| `970623b` | **9.20.0** | feat(paper): give Paper and Privacy the bottom bar and account menu |
| `08f661b` | 9.19.5 | refactor(paper): remove the standalone gym page |
| `02f4fcd` | 9.19.4 | chore(cache): raise the file version to 62 |
| `9961286` | 9.19.3 | test: cover the paper's title and abstract, and every page's breadcrumb |
| `3858310` | 9.19.2 | fix(ui): give Paper, Gym and Privacy the app's breadcrumb |
| `a0bd295` | 9.19.1 | fix(paper): describe the body-mass model as single-output throughout |
| `10fb684` | **9.19.0** | feat(paper): write the abstract |
| `b6212c1` | **9.18.0** | feat(paper): add the title |
| `fc2a74f` | 9.17.10 | fix(paper): restore the size of the body text |
| `cdfd516` | 9.17.9 | refactor(site): remove the folders that only redirected old addresses |
| `d0a2af9` | 9.17.8 | chore(cache): raise the file version to 60 |
| `869e965` | 9.17.7 | docs(guide): describe the order of the workout groups |
| `48db35d` | 9.17.6 | test(activity): check the order of the workout groups |
| `cd862ea` | 9.17.5 | fix(activity): order workouts by the sessions still owed |
| `3b0e66a` | 9.17.4 | chore(cache): raise the file version to 59 |
| `d05c60c` | 9.17.3 | docs: update the README, development and reference pages |
| `b1dc3db` | 9.17.2 | docs(guide): describe the new Settings, Tune, DRI and Micronutrients pages |
| `868724f` | 9.17.1 | test: cover the Settings pages, Micronutrients and the default order |
| `932fb81` | **9.17.0** | feat(home): list only pages in the top card |
| `649fe31` | **9.16.0** | feat(micronutrients): move Micronutrients to a page at /micronutrients/ |
| `10fc473` | 9.15.1 | fix(settings): point hints to the page that holds each value |
| `b068126` | **9.15.0** | feat(settings): give Tune and DRI pages of their own under Settings |
| `fee5bd2` | **9.14.0** | feat(nutrition): sort by Eaten, high to low, by default |
| `deb1e14` | **9.13.0** | feat(chart): remove the page screenshot |
| `b02af91` | **9.12.0** | feat(settings): remove Export Physique |
| `559a4d6` | 9.11.1 | style(ui): set fields in the body text size |
| `c21d50e` | **9.11.0** | feat(ui): keep the breadcrumb at the top while the page scrolls |
| `69795f8` | **9.10.0** | feat(activity): drop "Day" from the workout group names |
| `c784121` | **9.9.0** | feat(activity): mark finished workouts in light green in dark mode |
| `2de8c87` | 9.8.5 | fix(activity): mark logged workouts whatever the case of their names |
| `eca3ce8` | 9.8.4 | chore(cache): raise the file version to 50 |
| `12e5254` | 9.8.3 | docs: update the README, development and reference pages |
| `8190c64` | 9.8.2 | docs(guide): describe the settings forms, JSON rows and chart headings |
| `0266f3a` | 9.8.1 | test: cover the settings forms, button glow, scrollbar and heatmap height |
| `3cb32a1` | **9.8.0** | feat(ui): make every emoji button bounce in a round glow |
| `16ae4e1` | 9.7.1 | fix(motion): show no scrollbar while a page builds or moves in |
| `8df2d64` | **9.7.0** | feat(today): rename Intake Macros to Macronutrient |
| `bbf40ff` | **9.6.0** | feat(chart): fit the Daily Progress card to its squares |
| `7f4520f` | **9.5.0** | feat(activity): end the page with Activity Rotation |
| `7bcab97` | **9.4.0** | feat(chart): name the range on the Rotation cards |
| `69f8eab` | 9.3.1 | fix(ai): point missing-key messages to the Settings tab that fixes them |
| `3c018dc` | **9.3.0** | feat(settings): edit Tune, DRI, supplements and AI keys in boxes |
| `79e9ec2` | **9.2.0** | feat(settings): show Profile as a form and All at /setting/ |
| `fdd0662` | **9.1.0** | feat(tune): reopen on the value last solved for |
| `54de392` | **9.0.0** | feat(settings)!: keep Tune, DRI and Insight settings in JSON rows |
| `a438465` | 8.7.4 | chore(cache): raise the file version to 49 |
| `1c3190d` | 8.7.3 | docs(paper): replace the internal notes with a rights notice |
| `a6e4c4d` | 8.7.2 | docs: list the pages in the order the app shows them |
| `da134a3` | 8.7.1 | test(paper): check the sample day and foods outside the sample |
| `71432cf` | **8.7.0** | feat(paper): show a balanced diet as the sample day |
| `1319860` | **8.6.0** | feat(data): add foods and complete the nutrient values of the starter list |
| `398887e` | 8.5.4 | fix(paper): load the current food list and name foods outside the sample |
| `093f931` | 8.5.3 | chore(cache): raise the file version to 48 |
| `f87ec8d` | 8.5.2 | test: cover the paper, the DRI boxes and the body mass deviation |
| `6bb4cb3` | 8.5.1 | docs(paper): add a guide to the paper and update the README |
| `643a446` | **8.5.0** | feat(paper): split the calculators into three appendices and show micronutrient gaps |
| `c212c07` | **8.4.0** | feat(paper): add the literature review and conclusion and extend the introduction |
| `c8c2b3c` | **8.3.0** | feat(paper): add the amino acid, fatty acid, water, vitamin, mineral and upper limit requirements |
| `98cd335` | **8.2.0** | feat(paper): support tables and format the references in IEEE style |
| `f860897` | 8.1.1 | refactor(style): remove the rules no page uses and rename the heatmap classes |
| `93a149b` | **8.1.0** | feat(home): show the average body mass with its standard deviation, today included |
| `c7e369a` | 8.0.6 | fix(motion): run the heart trace beside the breadcrumb at 50 bpm with a fading trail |
| `972c8bc` | 8.0.5 | fix(offline): shorten the messages and use icons to choose a version |
| `44afdb0` | 8.0.4 | fix(dri): give every box one width and shorten the labels |
| `3dd5da8` | 8.0.3 | test(menu): wait for the color change to finish before comparing |
| `d45fd2d` | 8.0.2 | docs(offline): add the Works offline guide and update the related docs |
| `2f04406` | 8.0.1 | test(offline): cover saving, sending, conflicts and switching off |
| `8561d4d` | **8.0.0** | feat(offline)!: open the app and save days without internet, then send them safely |
| `a65ec58` | 7.6.2 | chore(offline): add the service worker and the offline module, not linked yet |
| `caf7b1c` | 7.6.1 | refactor(core): share the day write, the account initial and the no-connection error |
| `71161df` | **7.6.0** | feat(ui): draw a 70 bpm heart trace under the breadcrumb while connected |
| `d044526` | 7.5.1 | fix(dri): shorten the Basis column heading to Ref |
| `275ff37` | **7.5.0** | feat(dri): choose life stage, periods, diet and smoking from dropdowns under sex |
| `f0d1908` | **7.4.0** | feat(ui): show hover explanations on tap on touch screens |
| `e68ce28` | 7.3.1 | fix(home): show the period on the Micronutrient Gaps card |
| `b0848e2` | **7.3.0** | feat(home): move the page icons to the top and drop their card title |
| `f16a946` | 7.2.7 | chore(cache): raise the file version to 42 |
| `c582421` | 7.2.6 | docs(paper): match the Section 5 protein, fiber and carbohydrate bands to the calculator |
| `c48043c` | 7.2.5 | docs: add the documentation index and link it from the README |
| `a74d6c7` | 7.2.4 | docs(development): add setup, architecture, data access, security and release docs |
| `985a2a8` | 7.2.3 | docs(reference): add the data model, formulas, conventions, design system and site map |
| `5486f4a` | 7.2.2 | docs(guide): add a guide for every page and move the DRI guide beside them |
| `31c0caf` | 7.2.1 | docs: describe the automatic theme and the Settings tabs |
| `c4a2d8c` | **7.2.0** | feat(ui): follow the system's light or dark mode |
| `3e7f441` | 7.1.1 | fix(settings): list only Health's own AI responses |
| `7887138` | **7.1.0** | feat(settings): split the Health tab into Profile, Tune and DRI |
| `4a0b243` | **7.0.0** | feat(dri)!: add the Dietary Reference Intakes page |
| `2965b01` | 6.7.1 | chore: bump the script and stylesheet cache version |
| `5d01f63` | **6.7.0** | feat(insight): separate thousands in the Food insight |
| `c560724` | 6.6.2 | docs(readme): define major, minor and patch versions |
| `d6c379c` | 6.6.1 | docs(paper): update the case study to 181 days |
| `cc32725` | **6.6.0** | feat(physique): show a day's own Micronutrient Gaps |
| `ec544e4` | 6.5.1 | refactor(micronutrients): share the nutrient name's hover |
| `ba1e2c7` | **6.5.0** | feat(ui): make the Paper icon glow until sign-in |
| `cafa804` | **6.4.0** | feat(ui): show the Health tiles as home screen icons |
| `6505090` | **6.3.0** | feat(ui): move Progress below Micronutrient Gaps |
| `770bce8` | **6.2.0** | feat(nav): lead the breadcrumb with the app icon |
| `2412626` | 6.1.1 | fix(ui): keep the footer on screen on phones |
| `0305354` | **6.1.0** | feat(ui): add a Settings tile, keep the page centred and always show figures |
| `b048c5e` | 6.0.1 | docs(readme): describe the app's pages and how it keeps your data |
| `e79905a` | **6.0.0** | feat!: turn Health into an app that logs to the user's own Google Sheet |
| `4e8bc26` | 5.4.1 | chore: rename the site to Health |
| `a2fa02f` | **5.4.0** | feat(nutrition): list unsaved logged foods, swap by calories and show Eaten |
| `6f5fbee` | 5.3.3 | fix(physique): keep button emoji visible and soften the shortfall warning |
| `bd54ef1` | 5.3.2 | fix(nutrition): retry USDA requests that fail at random |
| `44a6062` | 5.3.1 | fix(health): forecast arrival from the rolling average and hold kg/week as a straight line |
| `4c433b3` | **5.3.0** | feat(micronutrients): list nutrients short of their target first |
| `e047252` | 5.2.1 | fix(physique): show the Consumption Breakdown's total grams as a whole number |
| `27fbd5d` | **5.2.0** | feat(physique): open Consumption by default on future days |
| `f1c24b7` | 5.1.1 | fix(physique): name the Summary's BMR row by its type |
| `09b9911` | **5.1.0** | feat(charts): give each graded chart series one legend entry |
| `49dc175` | 5.0.1 | fix(micronutrients): list nutrients without a target below the others |
| `e2e5ae0` | **5.0.0** | feat(health)!: add maintenance, lean gain and recomposition goals |
| `2d04496` | **4.58.0** | feat(micronutrients): show each row's unit once in a last column |
| `237c4aa` | **4.57.0** | feat(physique): resolve + - * / sums in Consumption lines on Calculate |
| `30fd75e` | 4.56.3 | fix(physique): make the breakdown table's TEF total match the Summary |
| `34e0a9d` | 4.56.2 | fix(physique): fix Calculate's merging, rounding and toast |
| `772ffab` | 4.56.1 | fix(physique): make Calculate settle in one click |
| `bf46886` | **4.56.0** | feat(physique): turn the form's Pattern tick into a button |
| `5fe37a0` | 4.55.1 | fix(physique): make Consumption the reference for Calculate |
| `28d3fc3` | **4.55.0** | feat(charts): give every dated chart one x axis |
| `771eebd` | **4.54.0** | feat(health): shorten displayed years and refactor the physique scripts |
| `552b0ac` | 4.53.4 | style(physique): gray the Consumption Breakdown's Amount column so it doesn't read as calories |
| `78f1b8e` | 4.53.3 | fix(forms): parse number fields without eval so the CSP stops rejecting every value |
| `39daf39` | 4.53.2 | fix(sheets): make every Google Sheets read and write safe and consistent |
| `0db0cf8` | 4.53.1 | refactor: tidy the health scripts and fix bugs |
| `27c3ceb` | **4.53.0** | feat(health): seed Tune from logged history and consolidate the intake charts |
| `d1c45d1` | **4.52.0** | feat(health): add body-shape checks to tune and stop unasked sign-in popups |
| `512281a` | **4.51.0** | feat(health): add safe pace chart, daily supplements and micronutrient gaps |
| `2a177ab` | **4.50.0** | feat(physique): multiply consumption groups and add quick bulk duplicate |
| `e353467` | 4.49.1 | fix(physique): give USDA and AI-priced breakdown rows a TEF |
| `9802b0e` | **4.49.0** | feat(gym): add a page for each workout group |
| `2c6db0b` | **4.48.0** | feat(physique): add a micronutrients page and site map |
| `b138aac` | **4.47.0** | feat(physique): sum amounts in the consumption total row |
| `cf5857f` | **4.46.0** | feat(paper): add the case study |
| `f76a474` | **4.45.0** | feat(ui): place every table in a titled card |
| `4643855` | **4.44.0** | feat(motion): centralise animations and split heatmap by month |
| `92f5690` | **4.43.0** | feat(motion): rebuild motion on spring physics |
| `0828a1a` | **4.42.0** | feat(motion): add opener-aware motion and unified toast messages |
| `2192a13` | **4.41.0** | feat(nutrition): list top USDA matches when completing a food |
| `cdada5d` | **4.40.0** | feat(charts): show dates in heatmap cells and grade TEF by goal |
| `90c63de` | **4.39.0** | feat(charts): smooth averages over L_p |
| `21fac18` | **4.38.0** | feat(charts): simplify body mass dots and use an L_p-day trend |
| `2b7fe7b` | **4.37.0** | feat(physique): reorganise the form into labelled cards |
| `4b4aaf1` | **4.36.0** | feat(charts): start the calorie trend at an averaged baseline |
| `21b3c61` | **4.35.0** | feat(charts): blend grade colours |
| `3f0c3c1` | **4.34.0** | feat(charts): add daily progress heatmap and five-step grading |
| `3b474c1` | **4.33.0** | feat(physique): add remain column and colour-coded derived amounts |
| `dce0176` | **4.32.0** | feat(physique): show selected BMR, macro rows and M in derived table |
| `d5e082d` | 4.31.1 | fix(tune): compute the BMR_avg ratio from today's figures |
| `d3c5630` | **4.31.0** | feat(paper): add the inverse and full-loop system diagrams |
| `1cb5fee` | **4.30.0** | feat(charts): render chart tooltips over the page |
| `d32d6fe` | **4.29.0** | feat(paper): match the calculation sheet to Tune's fields |
| `bb7338f` | **4.28.0** | feat(charts): add intake chart and optional detail charts |
| `e6cdf3a` | **4.27.0** | feat(charts): export health charts as PNG |
| `4a9f93a` | **4.26.0** | feat(charts): refit health chart axes to visible legend entries |
| `b13c311` | **4.25.0** | feat(tune): add BMR_avg basis and tidy settings and action buttons |
| `225b034` | **4.24.0** | feat(health): adopt section-page naming and add chart legends |
| `46570a0` | **4.23.0** | feat(physique): title-case workout names |
| `393dbba` | **4.22.0** | feat(tune): add navy body-fat and lean body mass choice |
| `d47601d` | **4.21.0** | feat(physique): hide Workout and Derived on Pattern forms |
| `9515493` | **4.20.0** | feat(activity): price new workout exercises with ai |
| `ab624f0` | **4.19.0** | feat(nav): let the sidebar hide and colour-code hub tiles |
| `ba9a0ec` | **4.18.0** | feat(charts): replace date pickers with range buttons |
| `00f9f06` | **4.17.0** | feat(activity): merge activity plan into one table with day badges |
| `1791a16` | **4.16.0** | feat(insight): add ai provider switch and stale-day badges |
| `507c4f7` | **4.15.0** | feat(tune): lay tune out as four cards with one bmr choice |
| `9ec21f1` | **4.14.0** | feat(activity): rename gym to workouts with cardio and neat |
| `ed6d3e3` | **4.13.0** | feat(ui): add an apple-style glass look |
| `8dabdf4` | **4.12.0** | feat(nutrition): add group field, grams-first amounts and group rotation |
| `ce98c75` | **4.11.0** | feat(physique): add collapsible derived table and calibration ramp-up |
| `5b0b44a` | **4.10.0** | feat(ui): show app version in footer and fire confetti on save |
| `fbce663` | **4.9.0** | feat(physique): add body-mass confetti and rename bmr column to derived |
| `0c79924` | 4.8.2 | style(ui): use one font family and show charts as cards |
| `0562b01` | 4.8.1 | fix(ui): let tables size to content and stop ios auto-zoom |
| `85bd495` | **4.8.0** | feat(activity): add gym page with quick logging and unify styles |
| `a603b23` | 4.7.3 | refactor(settings): keep a single settings page |
| `ec46411` | 4.7.2 | fix(physique): store daily mass change in kg/day |
| `6ec8144` | 4.7.1 | refactor(physique): store body-mass figures in the bmr cell |
| `58ca62f` | **4.7.0** | feat(paper): add the intake calorie appendix |
| `de99d53` | **4.6.0** | feat(physique): store daily mass metrics and the glycogen swing |
| `61896aa` | **4.5.0** | feat(paper): add deficit safety limits and a dietary requirements section |
| `27f4b53` | **4.4.0** | feat(paper): show the daily deficit as a share of BMR |
| `3fbbc8f` | 4.3.3 | fix(health): merge m and m̄ into one Status row and tidy logged rows |
| `2db6a65` | 4.3.2 | fix(paper): set the swimming MET to 5.0 |
| `b0087e3` | 4.3.1 | fix(ui): fit short pages to the screen and simplify logged Activity rows |
| `0361f74` | **4.3.0** | feat(paper): derive the default healthy body mass from BMI |
| `4b6d124` | **4.2.0** | feat(paper): add the activity energy expenditure appendix |
| `08c59bc` | **4.1.0** | feat(physique): suggest exercise names while typing a Workout |
| `646fe6d` | **4.0.0** | feat(paper)!: restructure the content into a full scientific paper |
| `1383c44` | 3.8.3 | docs(paper): introduce the multi-input system above Fig. 1 |
| `8a6be5a` | 3.8.2 | docs(paper): simplify the energy balance and body mass equations |
| `60240b0` | 3.8.1 | docs: move the copyright notice into a LICENSE file |
| `e2e5596` | **3.8.0** | feat(paper): add a contents sidebar and a disclaimer with a QR code |
| `467c8ae` | 3.7.2 | style(paper): refine the layout and caption of Fig. 1 |
| `413b1df` | 3.7.1 | style(ui): float phone bottom bars as pills and keep emoji buttons white |
| `7936a21` | **3.7.0** | feat(ui): add emoji action buttons, tile badges and forms that stay open |
| `ea03015` | **3.6.0** | feat(paper): move the content to LaTeX sources and add the system diagram |
| `71e7926` | **3.5.0** | feat(ui): make every form a page, drop the top bar, limit text colours |
| `ed6d17e` | 3.4.1 | fix(paper): sign the energy flows by physical direction |
| `3f38514` | **3.4.0** | feat(paper): split the sheet from the README and add subplots to Fig. 1 |
| `529d732` | **3.3.0** | feat(paper): number the sheet as a scientific document and chart body mass |
| `4c70f24` | 3.2.1 | chore: rename the project to Metabolic Model |
| `4bdb48b` | **3.2.0** | feat(calculator): add the sleep efficiency factor and carbohydrate band |
| `266f6cb` | **3.1.0** | feat(calculator): add fiber and fat target bands |
| `37fd52b` | **3.0.0** | feat(nav)!: split sections into hubs and pages with a wide-screen sidebar |
| `af5ebd4` | **2.47.0** | feat(settings): add Health Settings and read values from their sheets |
| `149a0c9` | **2.46.0** | feat(nutrition): order nutrients like Nutrition Facts, rename modes |
| `dc8ba7f` | 2.45.1 | fix(pwa): retire the service worker and sheet cache; smooth m̄ over L_p |
| `935cf97` | **2.45.0** | feat(calculator): add the glycogen and water swing, a footer and a favicon |
| `c3a5f97` | **2.44.0** | feat(health): add a Progress card to the health glance |
| `529d2a9` | **2.43.0** | feat(physique): give Pattern rows micronutrients and pattern-N addresses |
| `5da856f` | **2.42.0** | feat(nutrition): use standard units and refine the ingredient form |
| `951eaca` | **2.41.0** | feat(nutrition): add ingredient lock table, row addresses and prompts |
| `82a631b` | **2.40.0** | feat(tune): add equations and calculation dropdowns |
| `09adef9` | **2.39.0** | feat(nav): give every block and form its own address |
| `e944770` | **2.38.0** | feat(calculator): add a footer and a white background |
| `1e2ae50` | **2.37.0** | feat(ui): make forms full-screen on mobile |
| `a255f51` | **2.36.0** | feat(health): add block visibility toggle and catalogue propagation |
| `5d46023` | **2.35.0** | feat(calculator): extract the formula playground into a standalone calculator |
| `40fd392` | **2.34.0** | feat(insight): make the patterns period length editable |
| `1284b64` | **2.33.0** | feat(insight): add a patterns mode to health insight |
| `b5415f6` | **2.32.0** | feat(tune): add bmr calibration and a bmr_cal basis |
| `de52872` | **2.31.0** | feat(charts): replace weekly-bucket trends with a continuous ema |
| `076db37` | **2.30.0** | feat(ui): overhaul the mobile layout with a bottom nav |
| `c929ea4` | **2.29.0** | feat(health): add a log button to the activity modal |
| `780c4a2` | **2.28.0** | feat(health): add raw body mass to status and mask secrets in settings |
| `0a2421d` | **2.27.0** | feat(health): add activity rotation chart |
| `53068df` | 2.26.1 | fix(health): correct delta-m sign and keep status bento two columns |
| `105205e` | **2.26.0** | feat(tune): add a bmr/bmr_adp basis toggle and status bento layout |
| `fc2acbe` | **2.25.0** | feat(health): rebuild status card as an energy budget |
| `b14dc8a` | **2.24.0** | feat(nutrition): add normalize and capitalize names actions |
| `ee03ec7` | **2.23.0** | feat(tune): align formula playground notation with the model reference |
| `9b8be91` | **2.22.0** | feat(health): redesign status card and add sleep deprivation readouts |
| `3efa2f9` | **2.21.0** | feat(health): model sleep deprivation's effect on fat loss |
| `f0e031f` | **2.20.0** | feat(health): redesign glance cards and add a per-day bmr marker |
| `ad435d9` | **2.19.0** | feat(ui): show dashboard before sign-in and split large modules |
| `9a82709` | **2.18.0** | feat(health): add carbohydrate intake band and fix insight formatting |
| `77bbfed` | **2.17.0** | feat(physique): add today button and turn home page into a summary |
| `7e63ba4` | **2.16.0** | feat(physique): add desired rows and a consumption divisor syntax |
| `97acbdf` | **2.15.0** | feat(physique): add food-photo scan |
| `12888cf` | **2.14.0** | feat(physique): suggest ingredient names while typing consumption |
| `a19fe36` | **2.13.0** | feat(health): add fat intake chart and rename rest & recovery to sleep |
| `59eae41` | **2.12.0** | feat(nutrition): log selected ingredients to today's physique |
| `ba1e65a` | **2.11.0** | feat(tune): add fiber and fat bands and multi-macro consumption anchors |
| `8cf42f4` | **2.10.0** | feat(nutrition): unify USDA lookup into one micronutrients pull |
| `4c74da1` | **2.9.0** | feat(nutrition): add fiber, fat and carbohydrate columns |
| `fe4af24` | **2.8.0** | feat(insight): add a per-ingredient TEF column to food insight |
| `93209b4` | **2.7.0** | feat(physique): add a per-day TEF column and speed up first paint |
| `b3019da` | **2.6.0** | feat(physique): add a per-day micronutrients view |
| `331c6a9` | **2.5.0** | feat(health): account for glycogen swing in scoring and forecast |
| `0a365c8` | **2.4.0** | feat(nutrition): add a reference ring to the protein rotation donut |
| `5f3d68d` | **2.3.0** | feat(tune): add a glycogen and water swing to the formula playground |
| `7823391` | **2.2.0** | feat(health): add an activity weight column and sort micronutrients |
| `0d1de8b` | **2.1.0** | feat(nutrition): add daily reference values to micronutrients |
| `efa95bf` | **2.0.0** | feat(nutrition)!: pull USDA micronutrients and add a matching insight |
| `fea47db` | **1.10.0** | feat(health): grade protein overshoot, show body mass on progress bar |
| `a635d1e` | **1.9.0** | feat(physique): add division and protein anchors to calculate |
| `aaeb277` | **1.8.0** | feat(tune): add Katch-McArdle BMR, thermic effect and metabolic adaptation |
| `9f746e2` | 1.7.1 | refactor(health): rename sheet tabs to one-word names |
| `dc6825c` | **1.7.0** | feat(tune): add a weekly fat-loss percentage with solve mode and pin |
| `f19d644` | **1.6.0** | feat(auth): renew the token before forms open, add a plan insight |
| `21dea54` | **1.5.0** | feat(tune): add a lean-mass protein band and one-word panel buttons |
| `19a5a81` | **1.4.0** | feat(health): pin activity by time or burn, add protein sources insight |
| `3407376` | **1.3.0** | feat(health): make the activities catalogue editable in the app |
| `dc4de5f` | **1.2.0** | feat(physique): merge saves into an already-logged day |
| `3cd23fd` | **1.1.0** | feat(tune): solve the formula playground for any field |
| `0cff2d9` | **1.0.0** | feat(physique)!: replace the health log with a per-day physique sheet |
| `f5a1ebc` | **0.30.0** | feat(health): add an exercise instruction modal to the activity plan |
| `422290c` | **0.29.0** | feat(charts): mark weekly averages on the health indicator charts |
| `7936574` | 0.28.1 | style(ui): colour buttons by role and unify health indicator charts |
| `594b3db` | **0.28.0** | feat(health): classify ingredients and drive the forecast from the plan |
| `78cdd82` | **0.27.0** | feat(insight): merge the AI panels and curve the body weight forecast |
| `2e24ce3` | 0.26.1 | refactor(health): drop calibration and base the calorie bound on BMR |
| `593bfd9` | **0.26.0** | feat(health): add a body weight chart and a per-day calorie bound |
| `2e5d40a` | **0.25.0** | feat(nutrition): accept a food amount given as calories or kilojoules |
| `8f60baf` | **0.24.0** | feat(health): treat the calorie figure as a max or min based on the goal |
| `1b0edf9` | **0.23.0** | feat(health): make desired protein a band scaled off desired weight |
| `b3dc000` | 0.22.3 | fix(health): restore weighted OLS calibration and tighten deficit axis |
| `378a8e1` | 0.22.2 | fix(health): calibrate over multi-week windows and keep fitted values |
| `a91b044` | 0.22.1 | fix(health): regularize the calibration fit with weighted ridge |
| `f726c04` | **0.22.0** | feat(health): add a calorie deficit chart and calibrated/generic toggle |
| `06d7596` | **0.21.0** | feat(insight): add an activity insight panel with muscle group volume |
| `6549b28` | **0.20.0** | feat(insight): replace fixed lookbacks with custom date ranges |
| `6b233db` | **0.19.0** | feat(health): log activity calorie burn and use it in calibration |
| `58e79b1` | **0.18.0** | feat(insight): add an optional question box to wellness insight |
| `f501da4` | **0.17.0** | feat(health): add sleep bed/wake times, plateau alert and training plan |
| `5dcb5c8` | **0.16.0** | feat(health): add protein source rotation and body composition charts |
| `0833911` | **0.15.0** | feat(health): add reusable log patterns |
| `1427f89` | **0.14.0** | feat(nutrition): add a food insight panel and reflow health charts |
| `d089c45` | **0.13.0** | feat(nutrition): persist calculation breakdowns and standardize notes |
| `ed4c56c` | **0.12.0** | feat(nutrition): keep typed ingredient names, add spray and shot units |
| `edde6f0` | **0.11.0** | feat(nutrition): add a personal nutrition facts table for calculations |
| `df97eb1` | **0.10.0** | feat(health): calculate desired calories from a personalized TDEE |
| `662acc3` | **0.9.0** | feat(health): add bulk edit and a stacked activity chart |
| `a94194b` | **0.8.0** | feat(health): add protein estimates and an AI health insight report |
| `0f17b7e` | **0.7.0** | feat(health): add a calibrated body weight forecast |
| `aff13e0` | **0.6.0** | feat(health): add an AI calorie calculator and extract shared ui helpers |
| `0f24433` | **0.5.0** | feat(health): show the wellness charts over ten days |
| `7b7cd3d` | **0.4.0** | feat(health): space the weight forecast on a true time axis |
| `dcfe93b` | **0.3.0** | feat(health): read body mass, calorie, sleep and activity goals from settings |
| `66072c6` | **0.2.0** | feat(health): refine Wellness Log charts and add entry autocomplete |
| `9215a66` | **0.1.0** | feat(health): add a Wellness Log with charts, table and entry form |
