// ============================================================
// student.js - everything that happens on the STUDENT PORTAL (expenses, calendar, budget, bills...)
// REQUIREMENT: JavaScript - Fetch API, DOM updates, events, CRUD
//
// How this file works:
//   1. init() checks the login and sets up buttons.
//   2. load...() functions ask the backend for data (fetch) and
//      then show it on the page (render).
//   3. When the student adds/edits/deletes something, we send it
//      to the backend and then reload the data.
// ============================================================

let me;                                   // the logged-in student
let expenses = [];                        // all expenses from the server
let budget = { allowance: 0, targets: {} };
let rating = 5;
let newestAnnounceId = 0;                           // stars chosen in the feedback form
let editingId = null;                     // expense being edited (null = adding a new one)
let myBills = [];                         // bills from the landlord (shown on the calendar)
let schedule = [];                        // payments the student scheduled
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1); // month shown in the calendar

// ---------- START ----------
async function init() {
  me = await requireLogin('student');     // go to login page if not logged in
  if (!me) return;

  document.getElementById('user-name').textContent = me.full_name;
  document.getElementById('user-role').textContent = 'Student · Room ' + me.room_number;

  // Fill the dropdown menus
  fillOptions('expense-category', EXPENSE_CATEGORIES, 'Select category');
  fillOptions('payment-name', PAYMENT_TYPES, 'Select payment');
  resetExpenseForm();
  fillSelect('fb-category', FEEDBACK_CATEGORIES, 'General');
  drawStarInput();
  setupButtons();

  refreshAll();
}

function refreshAll() {
  loadDashboard();
  loadExpenses();
  loadBills();
  loadSchedule();
  loadAnnouncements();
  loadContact();
  loadFeedback();
}

// ---------- DASHBOARD (KPIs, banner and charts) ----------
async function loadDashboard() {
  try {
    // Ask for the report and the budget at the same time
    const [report, budgetData] = await Promise.all([
      api('GET', '/reports/student?today=' + todayISO()),
      api('GET', '/budget'),
    ]);
    budget = budgetData;
    renderBanner(report);
    renderKpis(report);
    renderAlert(report);
    drawCategoryChart('chart-category', report.byCategory);
    drawTargetChart('chart-target', budget.targets, report.byCategory);
    drawTrendChart('chart-trend', report.trend);
  } catch (err) { toast(err.message, 'error'); }
}

// The colored message at the top: "On track", "Watch your spending", etc.
function renderBanner(r) {
  let color, title, message;
  if (r.allowance <= 0) {
    color = 'blue'; title = 'Set your monthly allowance';
    message = 'Add your allowance and budget targets to unlock forecasts.';
  } else if (r.forecast > r.allowance) {
    color = 'red'; title = 'Over budget pace';
    message = `At this rate you'll spend ${peso(r.forecast)} — ${peso(r.forecast - r.allowance)} over your allowance.`;
  } else if (r.spentPct > 75) {
    color = 'yellow'; title = 'Watch your spending';
    message = `You've used ${r.spentPct.toFixed(0)}% of your allowance.`;
  } else {
    color = 'green'; title = 'On track';
    message = `Forecast ${peso(r.forecast)} of ${peso(r.allowance)} this month.`;
  }
  const banner = document.getElementById('banner');
  banner.className = 'card banner ' + color;
  banner.innerHTML = `<div class="title">${title}</div><div class="muted">${message}</div>`;
}

// The six number cards
function renderKpis(r) {
  const cards = [
    ['Monthly allowance', peso(r.allowance), 'Tap Allowance to update', ''],
    ['Total expenses', peso(r.spent), `${r.spentPct.toFixed(1)}% of allowance this month`, 'tone-yellow'],
    ['Remaining balance', peso(r.remaining), `${r.daysLeft} days left this month`, r.remaining < 0 ? 'tone-red' : 'tone-green'],
    ['Daily spending rate', peso(r.dailyRate), 'Average per day so far', 'tone-blue'],
    ['Forecast spending', peso(r.forecast), 'Projected month-end total', r.forecast > r.allowance && r.allowance > 0 ? 'tone-red' : 'tone-primary'],
    ['Safe daily budget', peso(r.safeDaily), 'To stay within allowance', 'tone-green'],
  ];
  document.getElementById('kpis').innerHTML = cards
    .map((c) => `<div class="card kpi ${c[3]}"><div class="label">${c[0]}</div><div class="value">${c[1]}</div><div class="hint">${c[2]}</div></div>`)
    .join('');
}

// ---------- EXPENSES PAGE (add form, recent list, search, CSV) ----------
async function loadExpenses() {
  try {
    expenses = await api('GET', '/expenses');
    renderExpenses();
  } catch (err) { toast(err.message, 'error'); }
}

// Fill a dropdown: first a "Select..." option, then the choices
function fillOptions(selectId, list, placeholder, selected) {
  const options = list.map((item) => `<option value="${esc(item)}" ${item === selected ? 'selected' : ''}>${esc(item)}</option>`);
  document.getElementById(selectId).innerHTML = `<option value="">${esc(placeholder)}</option>` + options.join('');
}

// When the student picks a Category, show the Expense Types that belong to it
function fillExpenseTypes(category, selectedType) {
  const types = EXPENSE_TYPES[category] || [];
  // An old expense may have a type that is not in the list - keep it so editing does not erase it
  if (selectedType && !types.includes(selectedType)) types.push(selectedType);
  fillOptions('expense-name', types, category ? 'Select expense type' : 'Select a category first', selectedType);
}

// Put the form back to "Add an Expense" mode
function resetExpenseForm() {
  editingId = null;
  document.getElementById('expense-form').reset();
  document.getElementById('expense-date').value = todayISO();
  fillExpenseTypes('', '');
  document.getElementById('expense-form-title').textContent = 'Add an Expense';
  document.getElementById('expense-submit').textContent = 'Add Expense';
  document.getElementById('expense-cancel').classList.add('hidden');
}

// "Edit" button: load the expense into the same form
function startEditExpense(id) {
  const expense = expenses.find((e) => e.id === id);
  if (!expense) return;
  editingId = id;
  const category = normalizeCategory(expense.category);
  document.getElementById('expense-category').value = category;
  fillExpenseTypes(category, expense.name);
  document.getElementById('expense-amount').value = expense.amount;
  document.getElementById('expense-date').value = expense.expense_date;
  document.getElementById('expense-form-title').textContent = 'Edit Expense';
  document.getElementById('expense-submit').textContent = 'Save Changes';
  document.getElementById('expense-cancel').classList.remove('hidden');
  document.getElementById('expense-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function saveExpense(event) {
  event.preventDefault();
  const body = {
    category: document.getElementById('expense-category').value,
    name: document.getElementById('expense-name').value,   // the Expense Type is saved as the name
    amount: document.getElementById('expense-amount').value,
    date: document.getElementById('expense-date').value,
  };
  try {
    // editingId = null means a new expense (POST). Otherwise update the existing one (PUT).
    if (editingId) await api('PUT', '/expenses/' + editingId, body);
    else await api('POST', '/expenses', body);
    toast(editingId ? 'Expense updated' : 'Expense added');
    resetExpenseForm();
    loadExpenses();
    loadDashboard(); // numbers, charts, alert and forecast change too
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteExpense(id) {
  const expense = expenses.find((e) => e.id === id);
  if (!confirm(`Delete "${expense.name}"?`)) return;
  try {
    await api('DELETE', '/expenses/' + id);
    if (editingId === id) resetExpenseForm();
    toast('Expense deleted');
    loadExpenses();
    loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
}

// Expenses that match what the student typed in the search box
function filteredExpenses() {
  const text = document.getElementById('search').value.toLowerCase();
  return expenses.filter((e) => `${e.name} ${normalizeCategory(e.category)} ${e.expense_date}`.toLowerCase().includes(text));
}

// The "Recent Expenses" list
function renderExpenses() {
  const list = filteredExpenses();
  const box = document.getElementById('expense-list');
  if (!list.length) {
    box.innerHTML = `<p class="empty">${expenses.length ? 'No expenses match your search.' : 'No expenses recorded yet.'}</p>`;
    return;
  }
  box.innerHTML = list.map((e) => {
    const category = normalizeCategory(e.category);
    return `
      <div class="expense-item">
        <div class="expense-info">
          <b>${esc(e.name)}</b>
          <span class="muted"><span class="dot" style="background:${CATEGORY_COLORS[category]}"></span>${esc(category)} · ${esc(e.expense_date)}</span>
        </div>
        <div class="expense-amount">${peso(e.amount)}</div>
        <div class="expense-buttons">
          <button class="btn btn-small" data-action="edit-expense" data-id="${e.id}">Edit</button>
          <button class="btn btn-small btn-danger" data-action="delete-expense" data-id="${e.id}">Delete</button>
        </div>
      </div>`;
  }).join('');
}

// Budget Alert and Money Forecast (uses the numbers calculated by the backend report)
function renderAlert(r) {
  const alertBox = document.getElementById('alert');
  const forecastBox = document.getElementById('forecast');

  if (r.allowance <= 0) {
    alertBox.textContent = 'Set your monthly allowance (use the Allowance button) to get budget alerts.';
  } else if (r.spentPct >= 100) {
    alertBox.textContent = `⚠️ You are over your allowance by ${peso(r.spent - r.allowance)}. Try to pause Wants this month.`;
  } else if (r.spentPct >= 75) {
    alertBox.textContent = `⚠️ You have used ${r.spentPct.toFixed(0)}% of your allowance. Only ${peso(r.remaining)} is left.`;
  } else if (r.spent > 0) {
    alertBox.textContent = `✅ You are on track. You have used ${r.spentPct.toFixed(0)}% of your allowance.`;
  } else {
    alertBox.textContent = "You're all set! Start recording your expenses.";
  }

  if (r.spent <= 0) {
    forecastBox.textContent = 'Add expenses to see your spending forecast.';
  } else {
    let text = `At ${peso(r.dailyRate)} per day, you will spend about ${peso(r.forecast)} by the end of the month.`;
    if (r.allowance > 0) {
      const diff = r.allowance - r.forecast;
      text += diff >= 0 ? ` That is ${peso(diff)} under your allowance.` : ` That is ${peso(-diff)} over your allowance.`;
    }
    // only give a daily limit while there is still money left
    if (r.remaining > 0 && r.daysLeft > 0) {
      text += ` To stay within budget, spend at most ${peso(r.safeDaily)} per day for the next ${r.daysLeft} day${r.daysLeft === 1 ? '' : 's'}.`;
    }
    forecastBox.textContent = text;
  }
}

// Download the shown expenses as a .csv file (opens in Excel)
function exportCSV() {
  const list = filteredExpenses();
  if (!list.length) return toast('No expenses to export', 'error');
  const quote = (text) => `"${String(text).replace(/"/g, '""')}"`;
  const lines = ['Date,Expense,Category,Amount'];
  list.forEach((e) => lines.push([e.expense_date, quote(e.name), normalizeCategory(e.category), e.amount.toFixed(2)].join(',')));

  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `dormledge-expenses-${todayISO()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

// ---------- ALLOWANCE AND BUDGET TARGETS (pop-up form) ----------
function openBudgetDialog() {
  document.getElementById('bud-allowance').value = budget.allowance || '';
  document.getElementById('bud-targets').innerHTML = EXPENSE_CATEGORIES.map((c) => `
    <div class="field"><label for="target-${c}">${c}</label>
      <input type="number" min="0" step="0.01" id="target-${c}" class="target-input" data-category="${c}"
             value="${budget.targets[c] || ''}" placeholder="0"></div>`).join('');
  updateTargetTotal();
  document.getElementById('budget-dialog').showModal();
}

// "Targets total ₱X of ₱Y" under the form
function updateTargetTotal() {
  let total = 0;
  document.querySelectorAll('.target-input').forEach((input) => (total += Number(input.value) || 0));
  const allowance = Number(document.getElementById('bud-allowance').value) || 0;
  const text = document.getElementById('bud-total');
  text.textContent = `Targets total ${peso(total)} of ${peso(allowance)}`;
  text.style.color = total > allowance ? 'var(--yellow)' : '';
}

async function saveBudget(event) {
  event.preventDefault();
  const targets = {};
  document.querySelectorAll('.target-input').forEach((input) => (targets[input.dataset.category] = Number(input.value) || 0));
  try {
    await api('PUT', '/budget', { allowance: document.getElementById('bud-allowance').value, targets });
    document.getElementById('budget-dialog').close();
    toast('Budget saved');
    loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- BILLS ----------
async function loadBills() {
  try {
    const bills = await api('GET', '/bills/mine');
    myBills = bills;
    renderCalendar(); // landlord bills also appear on the calendar
    const box = document.getElementById('bill-table');
    if (!bills.length) { box.innerHTML = '<div class="empty">No bills issued to you yet.</div>'; return; }
    box.innerHTML = `<table>
      <thead><tr><th>Due date</th><th>Rent</th><th>Utilities</th><th>Total</th><th>Status</th></tr></thead>
      <tbody>${bills.map((b) => `
        <tr><td>${esc(b.due_date)}</td><td>${peso(b.rent)}</td><td>${peso(b.utilities)}</td>
            <td><b>${peso(b.rent + b.utilities)}</b></td><td>${statusPill(b.paid, b.due_date)}</td></tr>`).join('')}
      </tbody></table>`;
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- ANNOUNCEMENTS ----------
async function loadAnnouncements() {
  try {
    const list = await api('GET', '/announcements');
    newestAnnounceId = newestId(list);
    const seen = getSeenId(me.id, 'announce');
    showBadge('badge-announce', list.filter((n) => n.id > seen).length);
    document.getElementById('announcement-list').innerHTML = list.length
      ? list.map((n) => `
          <div class="list-item">
            <div class="top"><b>${esc(n.title)}</b><span class="pill tag">${esc(n.tag)}</span></div>
            <p>${esc(n.content)}</p><div class="date">${esc(niceDate(n.created_at))}</div>
          </div>`).join('')
      : '<div class="empty">No announcements from your landlord yet.</div>';
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- LANDLORD CONTACT ----------
async function loadContact() {
  try {
    const c = await api('GET', '/contact');
    document.getElementById('subtitle').textContent = `${c.dorm_name || 'Your dorm'} · track your allowance and daily spending`;

    // One row of the contact card (facebook becomes a link if it starts with http)
    const row = (label, value, isLink) => {
      const safeLink = isLink && value && /^https?:\/\//i.test(value);
      const shown = safeLink ? `<a href="${esc(value)}" target="_blank" rel="noopener noreferrer">${esc(value)}</a>` : esc(value || 'Not provided');
      return `<div class="contact-row"><span class="k">${label}</span><span class="v">${shown}</span></div>`;
    };
    document.getElementById('contact-card').innerHTML = `
      <div style="margin-bottom:12px"><div style="font-size:18px; font-weight:800">${esc(c.landlord_name || '—')}</div>
        <div class="muted">${esc(c.dorm_name || '')}${c.dorm_location ? ' · ' + esc(c.dorm_location) : ''}</div></div>
      ${row('Phone', c.phone)}${row('GCash', c.gcash)}${row('Facebook', c.facebook, true)}
      ${row('Office', c.office_location)}${row('Consultation hours', c.consultation_hours)}`;
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- FEEDBACK ----------
async function loadFeedback() {
  try {
    document.getElementById('feedback-wall').innerHTML = feedbackWallHTML(await api('GET', '/feedback'));
  } catch (err) { toast(err.message, 'error'); }
}

// The 5 clickable stars
function drawStarInput() {
  let html = '<label style="display:inline; margin-right:8px">Your rating</label>';
  for (let i = 1; i <= 5; i++) html += `<button type="button" data-star="${i}" class="${i <= rating ? 'on' : ''}">★</button>`;
  document.getElementById('star-input').innerHTML = html;
}

async function sendFeedback(event) {
  event.preventDefault();
  try {
    await api('POST', '/feedback', {
      rating,
      category: document.getElementById('fb-category').value,
      message: document.getElementById('fb-message').value,
      anonymous: document.getElementById('fb-anon').checked,
    });
    document.getElementById('fb-message').value = '';
    document.getElementById('fb-anon').checked = false;
    rating = 5; drawStarInput();
    toast('Thanks for your feedback!');
    loadFeedback();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- CALENDAR PAGE ----------
// The calendar shows TWO kinds of payments:
//   1. bills from the landlord (read only, from /api/bills/mine)
//   2. payments the student scheduled (from /api/schedule, can be marked paid or deleted)
async function loadSchedule() {
  try {
    schedule = await api('GET', '/schedule');
    renderCalendar();
  } catch (err) { toast(err.message, 'error'); }
}

// Put both kinds into one list so the calendar can treat them the same way
function allPayments() {
  const fromLandlord = myBills.map((b) => ({
    own: false, id: b.id, name: 'Rent & utilities', amount: b.rent + b.utilities, due_date: b.due_date, paid: b.paid,
  }));
  const fromStudent = schedule.map((p) => ({
    own: true, id: p.id, name: p.name, amount: p.amount, due_date: p.due_date, paid: p.paid,
  }));
  return fromLandlord.concat(fromStudent);
}

// 'paid', 'overdue' or 'upcoming'
function paymentStatus(p) {
  if (p.paid) return 'paid';
  return p.due_date < todayISO() ? 'overdue' : 'upcoming';
}

function renderCalendar() {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`; // e.g. "2026-11"
  const payments = allPayments();

  document.getElementById('calendar-month').textContent =
    calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  // --- the grid: weekday names, empty cells before day 1, then one cell per day ---
  const firstWeekday = new Date(year, month, 1).getDay();      // 0 = Sunday
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  let html = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div class="cal-head">${d}</div>`).join('');
  for (let i = 0; i < firstWeekday; i++) html += '<div class="cal-day blank"></div>';
  for (let day = 1; day <= daysInMonth; day++) {
    const dateText = `${prefix}-${String(day).padStart(2, '0')}`;
    const dots = payments
      .filter((p) => p.due_date === dateText)
      .map((p) => `<span class="cal-dot ${paymentStatus(p)}" title="${esc(p.name)} - ${peso(p.amount)}">${esc(p.name)}</span>`)
      .join('');
    html += `<div class="cal-day ${dateText === todayISO() ? 'today' : ''}"><span class="cal-num">${day}</span>${dots}</div>`;
  }
  document.getElementById('calendar-grid').innerHTML = html;

  // --- the list of payments for this month ---
  const monthPayments = payments.filter((p) => p.due_date.startsWith(prefix)).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const box = document.getElementById('calendar-list');
  if (!monthPayments.length) {
    box.innerHTML = '<div class="empty">No payments scheduled this month.</div>';
    return;
  }
  box.innerHTML = `<table style="min-width:440px">
    <thead><tr><th>Due</th><th>Payment</th><th class="right">Amount</th><th>Status</th><th></th></tr></thead>
    <tbody>${monthPayments.map((p) => `
      <tr>
        <td class="nowrap">${esc(p.due_date)}</td>
        <td>${esc(p.name)}${p.own ? '' : ' <span class="muted" style="font-size:11px">(landlord)</span>'}</td>
        <td class="right"><b>${peso(p.amount)}</b></td>
        <td>${statusPill(p.paid, p.due_date)}</td>
        <td class="right nowrap">${p.own ? `
          <button class="btn btn-small" data-action="toggle-schedule-paid" data-id="${p.id}">${p.paid ? '↩ Unpaid' : '✔ Paid'}</button>
          <button class="btn btn-small btn-danger" data-action="delete-schedule" data-id="${p.id}">Delete</button>` : ''}
        </td>
      </tr>`).join('')}
    </tbody></table>`;
}

function changeMonth(step) {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + step, 1);
  renderCalendar();
}

async function addSchedule(event) {
  event.preventDefault();
  const dueDate = document.getElementById('payment-date').value;
  try {
    await api('POST', '/schedule', {
      name: document.getElementById('payment-name').value,
      amount: document.getElementById('payment-amount').value,
      dueDate,
    });
    document.getElementById('payment-form').reset();
    toast('Payment schedule added');
    // jump the calendar to the month of the new payment so the student sees it
    const [y, m] = dueDate.split('-').map(Number);
    calendarMonth = new Date(y, m - 1, 1);
    loadSchedule();
  } catch (err) { toast(err.message, 'error'); }
}

async function toggleSchedulePaid(id) {
  const payment = schedule.find((p) => p.id === id);
  try {
    await api('PATCH', `/schedule/${id}/paid`, { paid: !payment.paid });
    loadSchedule();
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteSchedule(id) {
  if (!confirm('Delete this payment schedule?')) return;
  try {
    await api('DELETE', '/schedule/' + id);
    toast('Payment schedule deleted');
    loadSchedule();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- BUTTONS AND EVENTS ----------
function setupButtons() {
  document.querySelector('a[href="#s-announcements"]').addEventListener('click', () => {
  setSeenId(me.id, 'announce', newestAnnounceId);
  showBadge('badge-announce', 0);
  });
  setInterval(loadAnnouncements, 15000); 
  document.getElementById('logout-btn').addEventListener('click', logout);
  document.getElementById('open-budget').addEventListener('click', openBudgetDialog);
  document.getElementById('edit-targets').addEventListener('click', openBudgetDialog);
  document.getElementById('export-csv').addEventListener('click', exportCSV);
  document.getElementById('search').addEventListener('input', renderExpenses);
  document.getElementById('expense-form').addEventListener('submit', saveExpense);
  document.getElementById('expense-category').addEventListener('change', (e) => fillExpenseTypes(e.target.value, ''));
  document.getElementById('expense-cancel').addEventListener('click', resetExpenseForm);
  document.getElementById('payment-form').addEventListener('submit', addSchedule);
  document.getElementById('prev-month').addEventListener('click', () => changeMonth(-1));
  document.getElementById('next-month').addEventListener('click', () => changeMonth(1));
  document.getElementById('budget-form').addEventListener('submit', saveBudget);
  document.getElementById('feedback-form').addEventListener('submit', sendFeedback);
  document.getElementById('budget-dialog').addEventListener('input', updateTargetTotal);

  // One listener for every button created inside the tables/stars/dialogs
  document.addEventListener('click', (event) => {
    const star = event.target.closest('[data-star]');
    if (star) { rating = Number(star.dataset.star); drawStarInput(); return; }

    const close = event.target.closest('[data-close]');
    if (close) { document.getElementById(close.dataset.close).close(); return; }

    const button = event.target.closest('[data-action]');
    if (!button) return;
    const id = Number(button.dataset.id);
    const action = button.dataset.action;
    if (action === 'edit-expense') startEditExpense(id);
    if (action === 'delete-expense') deleteExpense(id);
    if (action === 'toggle-schedule-paid') toggleSchedulePaid(id);
    if (action === 'delete-schedule') deleteSchedule(id);
  });
}

init();