// ============================================================
// charts.js - draws the charts using Chart.js
// REQUIREMENT: Modern web feature - dashboards and data visualization
//
// Chart.js is loaded from chart.umd.js (works offline).
// Each function below draws ONE chart into a <canvas> in the page.
// The numbers come from the backend (route-reports.js).
// ============================================================

// Chart colors/text for the dark theme
Chart.defaults.color = '#806B5A';
Chart.defaults.borderColor = 'rgba(73, 55, 44, 0.12)';
Chart.defaults.font.family = '"Segoe UI", system-ui, sans-serif';

// We remember each chart so we can delete the old one before drawing a new one
const drawnCharts = {};
function newChart(canvasId, config) {
  if (drawnCharts[canvasId]) drawnCharts[canvasId].destroy();
  drawnCharts[canvasId] = new Chart(document.getElementById(canvasId), config);
}


// If there is no data yet, hide the chart and show a friendly message instead
function showChartOrMessage(canvasId, hasData, message) {
  const canvas = document.getElementById(canvasId);
  let note = canvas.parentElement.querySelector('.chart-empty');
  if (!note) {
    note = document.createElement('div');
    note.className = 'empty chart-empty';
    canvas.parentElement.appendChild(note);
  }
  note.textContent = message;
  note.style.display = hasData ? 'none' : 'block';
  canvas.style.display = hasData ? 'block' : 'none';
  return hasData;
}

// Show pesos inside the chart tooltip
const pesoTooltip = { callbacks: { label: (item) => ` ${item.dataset.label || item.label}: ${peso(item.parsed.y ?? item.parsed)}` } };


// 1) STUDENT: pie chart - spending by category
function drawCategoryChart(canvasId, byCategory) {
  const names = EXPENSE_CATEGORIES.filter((c) => byCategory[c] > 0);
  if (!showChartOrMessage(canvasId, names.length > 0, 'No expenses this month yet.')) return;
  newChart(canvasId, {
    type: 'pie',
    data: {
      labels: names,
      datasets: [{ data: names.map((c) => byCategory[c]), backgroundColor: names.map((c) => CATEGORY_COLORS[c]), borderWidth: 2, borderColor: '#FFFCF8' }],
    },
    options: {
    maintainAspectRatio: false,
    plugins: { tooltip: { callbacks: { label: (item) => ` ${item.label}: ${peso(item.parsed)}` } }, legend: { position: 'bottom' } },
    },
  });
}

// 2) STUDENT: bar chart - budget target vs actual spending
function drawTargetChart(canvasId, targets, byCategory) {
  newChart(canvasId, {
    type: 'bar',
    data: {
      labels: EXPENSE_CATEGORIES,
      datasets: [
        { label: 'Target', data: EXPENSE_CATEGORIES.map((c) => targets[c] || 0), backgroundColor: '#965e0f', borderRadius: 4 },
        { label: 'Actual', data: EXPENSE_CATEGORIES.map((c) => byCategory[c] || 0), backgroundColor: '#583506', borderRadius: 4 },
      ],
    },
    options: { maintainAspectRatio: false, plugins: { tooltip: pesoTooltip, legend: { position: 'bottom' } } },
  });
}

// 3) STUDENT: line chart - spending for each day of the month
function drawTrendChart(canvasId, trend) {
  newChart(canvasId, {
    type: 'line',
    data: {
      labels: trend.map((t) => t.day),
      datasets: [{ label: 'Spent', data: trend.map((t) => t.amount), borderColor: '#a57c3e', backgroundColor: 'rgba(227, 169, 77, 0.65)', fill: true, tension: 0.3 }],
    },
    options: {
      maintainAspectRatio: false,
      plugins: { tooltip: { callbacks: { title: (items) => 'Day ' + items[0].label, label: (item) => ' ' + peso(item.parsed.y) } }, legend: { display: false } },
    },
  });
}

// 4) LANDLORD: combo chart - bars for rent, line with dots for utilities
function drawMonthlyChart(canvasId, monthly) {
  if (!showChartOrMessage(canvasId, monthly.length > 0, 'Add bills to see monthly trends.')) return;
  newChart(canvasId, {
    type: 'bar',                       // the main type is "bar"...
    data: {
      labels: monthly.map((m) => monthLabel(m.month)),
      datasets: [
        {
          label: 'Rent',
          data: monthly.map((m) => m.rent),
          backgroundColor: '#6f4609',
          borderRadius: 4,
          order: 1,                    // bigger number = drawn first (behind the line)
          yAxisID: 'y',                // uses the LEFT axis
        },
        {
          type: 'line',                // ...but this dataset is drawn as a line
          label: 'Utilities',
          data: monthly.map((m) => m.utilities),
          borderColor: '#b59261',      // line color
          backgroundColor: '#c59250',  // color inside the dots
          pointBorderColor: '#ad711d', // color of the dot edge
          borderWidth: 3,
          pointRadius: 6,              // size of the dots
          pointBorderWidth: 3,
          pointHoverRadius: 8,
          tension: 0.3,                // 0 = straight lines, higher = smoother curve
          order: 0,                    // 0 = drawn on top of the bars
          yAxisID: 'y2',               // uses the RIGHT axis
        },
      ],
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },   // hover shows both values of that month
      scales: {
        // Utilities are much smaller than rent, so the line gets its own scale on the right.
        // (Delete the whole "y2" block and the two yAxisID lines if you want ONE shared scale.)
        y:  { position: 'left',  beginAtZero: true, title: { display: true, text: 'Rent (₱)' } },
        y2: { position: 'right', beginAtZero: true, title: { display: true, text: 'Utilities (₱)' }, grid: { drawOnChartArea: false } },
      },
      plugins: { tooltip: pesoTooltip, legend: { position: 'bottom' } },
    },
  });
}