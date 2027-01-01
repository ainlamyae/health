// Fiber chart (Health Chart): red under the floor, light green past the ceiling (still met, as on Home and Log). Drawn by
// renderHealthMacroBandChart (health-chart-protein.js).
function renderHealthFiberChart(entries) {
  renderHealthMacroBandChart(entries, {
    id: 'fiber',
    key: 'fiberG',
    symbol: 'F',
    getBand: getFiberDesiredBandG,
    withinBand: withinFiberBand,
    overColor: '--chart-good-light',
    underColor: '--chart-bad',
    mark: 'cap',
    rerender: renderHealthFiberChart,
  });
}
