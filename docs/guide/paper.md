# Paper

[Docs](../README.md) › Guide

The [Paper](https://ainlamyae.github.io/health/paper/) is the model behind the app, written as a scientific paper. It opens without signing in, and its appendices run the app's own calculators.

## What it holds

| Section | Content |
|---|---|
| 1 Introduction | Obesity, then macronutrient and micronutrient gaps |
| 2 Literature Review | Models of body mass, systems engineering, digital twins, nutrient tracking, and the gap the paper addresses |
| 3 System Diagram | The metabolic system, its inverse, and the full loop |
| 4 Human Metabolic System Model | Body profile, basal metabolic rates, energy balance, mass trajectory |
| 5 Dietary Requirements | The daily range of each macronutrient and micronutrient, and the deficit's safety limits |
| 6 Case Study | 181 days of one person's logged data |
| 7–9 | Conclusion, glossary, references |

## Appendices

| Appendix | The app's own | On the paper |
|---|---|---|
| A Interactive Calculation Sheet | [Tune](tune.md) | The plan |
| B Dietary Reference Intakes | [DRI](dri.md) | Shares sex, height, age and body mass with A; its source list is left out, as the paper cites them |
| C Daily Intake and Activity | [Physique](physique.md) log | Micronutrient Gaps are measured against the amounts in B |

They start on example figures, and nothing typed is saved.

## Editing it

Each section is a file in `paper/content/`, numbered in page order. `paper/assets/script.js` turns it into the page; it reads only the LaTeX below.

| To add | Write |
|---|---|
| A heading | `\section{}`, `\subsection{}` or `\subsubsection{}`; numbers and the contents list are automatic |
| An equation | `\begin{equation}` with a `\label{eqn_x}`; refer to it with `\eqref{eqn_x}` |
| A table | `\begin{table}` with a `\caption`, a `\label{tab_x}` and one `tabular`; refer to it with `\ref{tab_x}` |
| A figure | `\begin{figure}` with `\includegraphics`, a `\caption` and a `\label{fig_x}` |
| A citation | `\cite{ref_x}`, one key each |

- **References:** `9 References.bib`, shown in IEEE style. The order is the order of first citation, so a new entry goes where it is first cited.
- **Entry types:** `article`, `inproceedings`, `book`, `techreport`, and `misc` for a web page. Journal names are typed abbreviated; more than six authors show as *et al.*
- **Glossary:** `8 Glossary.tex`. A new symbol, subscript or acronym needs its line there.
- **Figures shared with the app:** a changed DRI amount must change in Section 5's tables too.

## Tests

`node tests/app.mjs paper` checks that references are in citation order, every subscript in an equation is in the glossary, Section 5's tables match the calculator, and the appendices recalculate.

## Related

- [DRI](dri.md): the calculator Section 5 describes.
- [Health formulas](../reference/health-formulas.md): the same model as the app codes it.
