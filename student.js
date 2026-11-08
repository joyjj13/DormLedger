// ============================================================
// student.js - everything that happens on the STUDENT PORTAL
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
let rating = 5;                           // stars chosen in the feedback form
let newestAnnounceId = 0;   
let newestBillId = 0;
let newestFeedbackId = 0; 
// ---------- START ----------
async function init() {
  me = await requireLogin('student');     // go to login page if not logged in
  if (!me) return;

  document.getElementById('user-name').textContent = me.full_name;
  document.getElementById('user-role').textContent = 'Student · Room ' + me.room_number;

  // Fill the dropdown menus
  fillSelect('exp-category', EXPENSE_CATEGORIES, 'Food');
  fillSelect('fb-category', FEEDBACK_CATEGORIES, 'General');
  drawStarInput();
  setupButtons();

  refreshAll();
}

function refreshAll() {
  loadDashboard();
  loadExpenses();
  loadBills();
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

// ---------- EXPENSES (table, search, CSV) ----------
async function loadExpenses() {
  try {
    expenses = await api('GET', '/expenses');
    renderExpenses();
  } catch (err) { toast(err.message, 'error'); }
}

// Expenses that match what the student typed in the search box
function filteredExpenses() {
  const text = document.getElementById('search').value.toLowerCase();
  return expenses.filter((e) => `${e.name} ${e.category} ${e.expense_date}`.toLowerCase().includes(text));
}

function renderExpenses() {
  const list = filteredExpenses();
  const box = document.getElementById('expense-table');
  if (!list.length) {
    box.innerHTML = `<div class="empty">${expenses.length ? 'No expenses match your search.' : 'No expenses logged yet. Click “Log expense” to add one.'}</div>`;
    return;
  }
  const rows = list.map((e) => `
    <tr>
      <td class="muted">${esc(e.expense_date)}</td>
      <td><b>${esc(e.name)}</b></td>
      <td><span class="pill"><span class="dot" style="background:${CATEGORY_COLORS[e.category] || '#8b97ab'}"></span>${esc(e.category)}</span></td>
      <td class="right"><b>${peso(e.amount)}</b></td>
      <td class="right nowrap">
        <button class="btn btn-small" data-action="edit-expense" data-id="${e.id}">Edit</button>
        <button class="btn btn-small btn-danger" data-action="delete-expense" data-id="${e.id}">Delete</button>
      </td>
    </tr>`).join('');
  box.innerHTML = `<table>
      <thead><tr><th>Date</th><th>Expense</th><th>Category</th><th class="right">Amount</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table>`;
}

// Download the shown expenses as a .csv file (opens in Excel)
function exportCSV() {
  const list = filteredExpenses();
  if (!list.length) return toast('No expenses to export', 'error');
  const quote = (text) => `"${String(text).replace(/"/g, '""')}"`;
  const lines = ['Date,Expense,Category,Amount'];
  list.forEach((e) => lines.push([e.expense_date, quote(e.name), e.category, e.amount.toFixed(2)].join(',')));

  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `dormledge-expenses-${todayISO()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

// ---------- ADD / EDIT EXPENSE (pop-up form) ----------
function openExpenseDialog(expense) {
  document.getElementById('expense-dialog-title').textContent = expense ? 'Edit expense' : 'Log expense';
  document.getElementById('exp-id').value = expense ? expense.id : '';
  document.getElementById('exp-name').value = expense ? expense.name : '';
  document.getElementById('exp-amount').value = expense ? expense.amount : '';
  document.getElementById('exp-date').value = expense ? expense.expense_date : todayISO();
  document.getElementById('exp-category').value = expense ? expense.category : 'Food';
  document.getElementById('expense-dialog').showModal();
}

async function saveExpense(event) {
  event.preventDefault();
  const id = document.getElementById('exp-id').value;
  const body = {
    name: document.getElementById('exp-name').value,
    amount: document.getElementById('exp-amount').value,
    date: document.getElementById('exp-date').value,
    category: document.getElementById('exp-category').value,
  };
  try {
    // No id = new expense (POST). Has id = update existing (PUT).
    if (id) await api('PUT', '/expenses/' + id, body);
    else await api('POST', '/expenses', body);
    document.getElementById('expense-dialog').close();
    toast(id ? 'Expense updated' : 'Expense added');
    if (!id && body.category === 'Rent') {
      setSeenId(me.id, 'bill', newestBillId);
      showBadge('badge-bills', 0);
    }
    loadExpenses();
    loadDashboard(); // numbers and charts change too
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteExpense(id) {
  const expense = expenses.find((e) => e.id === id);
  if (!confirm(`Delete "${expense.name}"?`)) return;
  try {
    await api('DELETE', '/expenses/' + id);
    toast('Expense deleted');
    loadExpenses();
    loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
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
newestBillId = newestId(bills);
const seen = getSeenId(me.id, 'bill');
showBadge('badge-bills', bills.filter((b) => !b.paid && b.id > seen).length);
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
    const list = await api('GET', '/feedback');
newestFeedbackId = newestId(list);
const seen = getSeenId(me.id, 'feedback');
showBadge('badge-feedback', list.filter((f) => f.id > seen && !f.is_mine).length);
document.getElementById('feedback-wall').innerHTML = feedbackWallHTML(list);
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

// ---------- BUTTONS AND EVENTS ----------
function setupButtons() {
  
document.querySelector('a[href="#s-announcements"]').addEventListener('click', () => {
  setSeenId(me.id, 'announce', newestAnnounceId);
  showBadge('badge-announce', 0);
});
document.querySelector('a[href="#s-feedback"]').addEventListener('click', () => {
  setSeenId(me.id, 'feedback', newestFeedbackId);
  showBadge('badge-feedback', 0);
});


setInterval(() => { loadAnnouncements(); loadFeedback(); loadBills(); }, 15000);
  document.getElementById('logout-btn').addEventListener('click', logout);
  document.getElementById('open-expense').addEventListener('click', () => openExpenseDialog(null));
  document.getElementById('open-budget').addEventListener('click', openBudgetDialog);
  document.getElementById('edit-targets').addEventListener('click', openBudgetDialog);
  document.getElementById('export-csv').addEventListener('click', exportCSV);
  document.getElementById('search').addEventListener('input', renderExpenses);
  document.getElementById('expense-form').addEventListener('submit', saveExpense);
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
    if (button.dataset.action === 'edit-expense') openExpenseDialog(expenses.find((e) => e.id === id));
    if (button.dataset.action === 'delete-expense') deleteExpense(id);
  });
}

init();
