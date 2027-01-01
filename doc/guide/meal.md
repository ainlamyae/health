# Meal

[Docs](../README.md) › Guide

Meal is a library of prepared food: each card is a set of foods to add to a day in a tap.

## At a glance

- **Address:** `/meal/`, from its 🥗 tile; a meal opens at `/meal/<number>/`.
- **Kept with the days:** a meal is a row of the Physique tab with no date; [Log](log.md), the charts and Insight leave it out.

## What it shows

- **Date:** the date 📝 adds to; today unless you pick another.
- **A card per meal:** each food's Amount, Cal, Pro, DF, Fat, Crb and TEF, then a Total row, as in Log's Consumption card.
- **Micronutrient:** on a meal's own page, under Consumption: how rich its foods are in each vitamin, mineral and other nutrient, richest first, with the [Micronutrient](log.md) page's bar (full at all a day needs) and the amount in the whole meal.
  - **Food alone:** your daily supplements aren't in it, and nothing is marked low, since a meal isn't a day.
  - **Hover or tap a name** for the amount from each food. Foods with no 🧬 Micronutrients pulled are named under the table.
  - **Not listed:** the macros, which Consumption has, with sugars and water, and nutrients with no daily amount to compare with; 🧬 lists them all.
- **Number:** the meal's place among the meals in the sheet, on its card, in the breadcrumb and in its address; deleting one renumbers those after it.

## Actions

- **Tick, then 📝 Log:** tap one card or several, then 📝 in the bottom bar opens the day's Log form with them after what it already holds. Change amounts and 🧮 if you like; nothing is saved until 💾.
- **➕ Add, ✏️ Edit:** Log's form with only Consumption and the Micronutrient card; 📷 🧬 🧮 💾 ❌ work as there.
- **🧬 Micronutrient** (a saved meal's form): every nutrient in a table, against the day's ideal.
- **🗑️ Delete:** asks first; days it was added to stay as they are.

## Rules & calculations

- **Saved blank:** Date, Body Mass, Bed, Wake, Workout, Duration and AEE.
- **A copy, not a link:** editing a meal changes no day it was added to.
- **Needs a connection** to save; see [Works offline](offline.md).

## Code

| File | Role |
|---|---|
| `asset/script/health-meal.js` | Cards, numbers and adding to a day |
| `asset/script/health-physique.js` | The form, its Micronutrient card (`renderMealMicronutrients`), saving and deleting |

## Related

- [Log](log.md): the days meals are added to.
- [Pantry](pantry.md): the foods meals are priced from.
