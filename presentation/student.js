// ============================================================
// student.js - everything that happens on the STUDENT PORTAL (expenses, calendar, budget, bills...)
// REQUIREMENT: JavaScript - Fetch API, DOM updates, events, CRUD
// ============================================================

let me;                                   
let expenses = [];                        
let budget = { allowance: 0, targets: {} };
let rating = 5;
let newestAnnounceId = 0;                           
let editingId = null;                    
let myBills = [];                         
let schedule = [];                      
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1); 

// ---------- START ----------
async function init() {
  me = await requireLogin('student');   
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

let lastBannerTitle = '';  
let showPopupNext = false;  
let bannerFirstRun = true;   // para hindi lagi  magpopup sa unang load ng page

function showBudgetPopup(kind, title, text) {
  const old = document.getElementById('budget-pop');
  if (old) old.remove();

  const box = document.createElement('div');
  box.id = 'budget-pop';
  box.className = 'budget-pop ' + kind;       // kind: bad, warn, good
  box.setAttribute('role', 'alert');

  const icon = document.createElement('div');
  icon.className = 'bp-icon';
  icon.textContent = kind === 'good' ? '✓' : '!';

  const body = document.createElement('div');
  body.className = 'bp-body';
  const t = document.createElement('b');
  t.textContent = title;
  const p = document.createElement('span');
  p.textContent = text;
  body.append(t, p);

  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'bp-close';
  x.setAttribute('aria-label', 'Close');
  x.textContent = '×';
  x.onclick = () => box.remove();

  box.append(icon, body, x);
  document.body.appendChild(box);

  // kusang mawawala pagkatapos ng 6 segundo
  setTimeout(() => {
    if (!box.isConnected) return;
    box.classList.add('bp-out');
    setTimeout(() => box.remove(), 400);
  }, 6000);
}

let budgetMsg = '';   // mensahe na ipapakita rin sa "Budget Alert"
function renderBanner(r) {
  const targets = (budget && budget.targets) || {};
  const over = [], near = [];
  EXPENSE_CATEGORIES.forEach((c) => {
    const t = Number(targets[c]) || 0;
    const a = (r.byCategory && r.byCategory[c]) || 0;
    if (t <= 0) return;                                   // walang target ang category na ito
    if (a > t) over.push(`${c} (${peso(a - t)} over)`);
    else if (a >= t * 0.8) near.push(`${c} (${Math.round((a / t) * 100)}% used)`);
  });
  const hasTargets = EXPENSE_CATEGORIES.some((c) => (Number(targets[c]) || 0) > 0);

  let color, title, popup = null;
  if (r.allowance <= 0 && !hasTargets) {
    color = 'blue'; title = 'Set your monthly allowance';
  } else if (r.allowance > 0 && r.spentPct >= 100) {
    color = 'red'; title = 'Over budget';
    popup = ['bad', 'Over budget!', `You already spent more than your allowance by ${peso(r.spent - r.allowance)}.`];
  } else if (over.length) {
    color = 'red'; title = 'Over your target';
    popup = ['bad', 'Over your budget target!', 'Over target: ' + over.join(', ') + '.'];
  } else if (near.length) {
    color = 'yellow'; title = 'Near your limit';
    popup = ['warn', 'Careful!', 'Almost at your target: ' + near.join(', ') + '.'];
  } else if (r.allowance > 0 && r.spentPct >= 75) {
    color = 'yellow'; title = 'Watch your spending';
    popup = ['warn', 'Careful!', `You have used ${r.spentPct.toFixed(0)}% of your allowance.`];
  } else {
    color = 'green'; title = 'On track';
    popup = ['good', 'Good job!', 'You are still within your budget targets.'];
  }

  // para sa "Budget Alert" na text
  budgetMsg = (popup && !(color === 'green' && r.spent <= 0)) ? popup[2] : '';

  const el = document.getElementById('banner');
  document.getElementById('banner-title').textContent = title;

  const changed = title !== lastBannerTitle;
  lastBannerTitle = title;

  if (changed) {
    el.className = 'card banner ' + color;
    void el.offsetWidth;
    el.classList.add(color === 'red' ? 'bad-anim' : 'good-anim');
  }

  // lalabas lang kapag may bagong expense, o nagbago ang estado habang ginagamit (hindi sa unang load)
  if (popup && ((changed && !bannerFirstRun) || showPopupNext)) {
    showBudgetPopup(popup[0], popup[1], popup[2]);
  }
  showPopupNext = false;
  bannerFirstRun = false;
}

// 6 number cards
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


function fillExpenseTypes(category, selectedType) {
  const types = EXPENSE_TYPES[category] || [];
 
  if (selectedType && !types.includes(selectedType)) types.push(selectedType);
  fillOptions('expense-name', types, category ? 'Select expense type' : 'Select a category first', selectedType);
}


function resetExpenseForm() {
  editingId = null;
  document.getElementById('expense-form').reset();
  document.getElementById('expense-date').value = todayISO();
  fillExpenseTypes('', '');
  document.getElementById('expense-form-title').textContent = 'Add an Expense';
  document.getElementById('expense-submit').textContent = 'Add Expense';
  document.getElementById('expense-cancel').classList.add('hidden');
}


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
    name: document.getElementById('expense-name').value,   
    amount: document.getElementById('expense-amount').value,
    date: document.getElementById('expense-date').value,
  };
  try {
    
    if (editingId) await api('PUT', '/expenses/' + editingId, body);
    else await api('POST', '/expenses', body);
    toast(editingId ? 'Expense updated' : 'Expense added');
    resetExpenseForm();
    loadExpenses();
        toast(editingId ? 'Expense updated' : 'Expense added');
    resetExpenseForm();
    loadExpenses();
    showPopupNext = true;     
    loadDashboard(); 
    
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteExpense(id) {
  const expense = expenses.find((e) => e.id === id);
  if (!(await confirmDialog(`Delete "${expense.name}"?`))) return;
  try {
    await api('DELETE', '/expenses/' + id);
    if (editingId === id) resetExpenseForm();
    toast('Expense deleted');
    loadExpenses();
    loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
}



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



function renderAlert(r) {
  const alertBox = document.getElementById('alert');
  const forecastBox = document.getElementById('forecast');

    if (budgetMsg) {
    alertBox.textContent = budgetMsg;
  } else if (r.allowance <= 0) {
    alertBox.textContent = `You are over your allowance by ${peso(r.spent - r.allowance)}. Try to pause Wants this month.`;
  } else if (r.forecast > r.allowance) {
    color = 'yellow'; title = 'Over budget pace';
    popup = ['warn', 'Careful: over budget pace', 'At this pace, your money will not last until the end of the month.'];
  } else if (r.spentPct >= 75) {
    alertBox.textContent = `You have used ${r.spentPct.toFixed(0)}% of your allowance. Only ${peso(r.remaining)} is left.`;
  } else if (r.spent > 0) {
    alertBox.textContent = `You have used ${r.spentPct.toFixed(0)}% of your allowance.`;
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
 
    
    if (r.remaining > 0 && r.daysLeft > 0) {
      text += ` To stay within budget, spend at most ${peso(r.safeDaily)} per day for the next ${r.daysLeft} day${r.daysLeft === 1 ? '' : 's'}.`;
    }
    forecastBox.textContent = text;
  }
}


// ---------- MONTHLY EXPENSE STATEMENT (a copy the student can show to parents) ----------
function statementHTML(ym, withList = true) {
  const list = expenses.filter((e) => e.expense_date.startsWith(ym))
    .sort((a, b) => a.expense_date.localeCompare(b.expense_date) || a.id - b.id);
  const total = list.reduce((sum, e) => sum + e.amount, 0);
  const allowance = budget.allowance || 0;
  const left = allowance - total;
  const shortDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });

  const byCategory = {};
  EXPENSE_CATEGORIES.forEach((c) => (byCategory[c] = 0));
  list.forEach((e) => { const c = normalizeCategory(e.category); byCategory[c] = (byCategory[c] || 0) + e.amount; });
  
  const topCategory = total > 0 ? Object.keys(byCategory).sort((x, y) => byCategory[y] - byCategory[x])[0] : null;
  const byDate = [];
  list.forEach((e) => {
    const last = byDate[byDate.length - 1];
    if (last && last.date === e.expense_date) last.items.push(e);
    else byDate.push({ date: e.expense_date, items: [e] });
  });
  return `
    <div class="receipt-head">
      <h2>Monthly Expense Statement</h2>
      <p>${esc(monthLabel(ym))}</p>
    </div>
    <div class="receipt-row"><span>Student</span><b>${esc(me.full_name)}</b></div>
    <div class="receipt-row"><span>Room</span><b>${esc(me.room_number || '—')}</b></div>
    <div class="receipt-row"><span>Date issued</span><b>${esc(receiptDate(todayISO()))}</b></div>

    <h3>Summary</h3>
    <table class="statement-table">
      <tr><td>Monthly allowance</td><td class="r">${allowance > 0 ? peso(allowance) : 'not set'}</td></tr>
      <tr><td>Total spent</td><td class="r"><b>${peso(total)}</b>${allowance > 0 ? ` (${((total / allowance) * 100).toFixed(0)}%)` : ''}</td></tr>
      ${allowance > 0 ? `<tr><td>${left >= 0 ? 'Remaining' : 'Over allowance by'}</td><td class="r"><b>${peso(Math.abs(left))}</b></td></tr>` : ''}
    </table>

    <h3>Where the money went</h3>
    ${topCategory ? `<p class="statement-top">Biggest spending: <b>${esc(topCategory)}</b> &mdash; ${peso(byCategory[topCategory])} (${((byCategory[topCategory] / total) * 100).toFixed(0)}% of all spending)</p>` : ''}
    <table class="statement-table">
      <thead><tr><th>Category</th><th class="r">Amount</th><th class="r">Share</th><th></th></tr></thead>
      <tbody>${Object.keys(byCategory).map((c) => {
        const pct = total > 0 ? (byCategory[c] / total) * 100 : 0;
        return `
        <tr class="${c === topCategory ? 'top-row' : ''}"><td>${c === topCategory ? '&#9733; ' : ''}${esc(c)}</td><td class="r">${peso(byCategory[c])}</td>
          <td class="r">${total > 0 ? pct.toFixed(0) + '%' : '—'}</td><td class="bar-text">${'█'.repeat(Math.round(pct / 5))}</td></tr>`;
      }).join('')}
      </tbody>
    </table>

        ${withList ? `
    <h3>All expenses (${list.length})</h3>
    <table class="statement-table">
      <thead><tr><th>Expense</th><th>Category</th><th class="r">Amount</th></tr></thead>
      <tbody>${list.length ? byDate.map((g) => `
        <tr class="date-row"><td colspan="3">${shortDate(g.date)}</td></tr>
        ${g.items.map((e) => `<tr><td>${esc(e.name)}</td><td>${esc(normalizeCategory(e.category))}</td><td class="r">${peso(e.amount)}</td></tr>`).join('')}`).join('')
        : '<tr><td colspan="3">No expenses in this month.</td></tr>'}
      </tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="r">${peso(total)}</td></tr></tfoot>
    </table>` : ''}

    <div class="statement-signs">
      <div><div class="line"></div><span>${esc(me.full_name)}<br>Student</span></div>
      <div><div class="line"></div><span>&nbsp;<br>Parent / Guardian</span></div>
    </div>
    <p class="receipt-note">Allowance shown is the monthly allowance currently set in DormLedger.</p>`;
}
// Opens the statement with a month picker. Print / Save as PDF shows only the paper.
function showExpenseStatement() {
  if (!expenses.length) return toast('No expenses yet', 'error');
  const months = [...new Set(expenses.map((e) => e.expense_date.slice(0, 7)))].sort().reverse();
  const thisMonth = todayISO().slice(0, 7);
  const overlay = document.createElement('div');
  overlay.className = 'receipt-overlay';
  overlay.innerHTML = `
    <div class="receipt-box statement-box">
      <div class="statement-bar">
        <label for="stmt-month">Month</label>
        <select id="stmt-month">${months.map((m) => `<option value="${m}" ${m === (months.includes(thisMonth) ? thisMonth : months[0]) ? 'selected' : ''}>${esc(monthLabel(m))}</option>`).join('')}</select>
        <label class="statement-check"><input type="checkbox" id="stmt-list" checked> Include expense list</label>
      </div>
      <div class="receipt-paper statement-paper" id="receipt-paper"></div>
      <div class="receipt-actions">
        <button type="button" class="btn" id="stmt-print">Print / Save as PDF</button>
        <button type="button" class="btn" id="stmt-close">Close</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const select = overlay.querySelector('#stmt-month');
  const paper = overlay.querySelector('#receipt-paper');
  const listBox = overlay.querySelector('#stmt-list');
  const draw = () => { paper.innerHTML = statementHTML(select.value, listBox.checked); };
  select.addEventListener('change', draw);
  listBox.addEventListener('change', draw);
  draw();

  const close = () => overlay.remove();
  overlay.querySelector('#stmt-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#stmt-print').addEventListener('click', () => window.print());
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
    renderCalendar();
    const box = document.getElementById('bill-table');
    if (!bills.length) { box.innerHTML = '<div class="empty">No bills issued to you yet.</div>'; return; }
                box.innerHTML = `<table>
      <thead><tr><th>Due date</th><th>Category</th><th>Type</th><th class="right">Amount</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>${bills.map((b) => `
          <tr><td>${esc(b.due_date)}</td><td>${esc(billCategory(b))}</td><td>${esc(billType(b))}</td>
            <td class="right"><b>${peso(billAmount(b))}</b></td><td>${statusPill(b.paid, b.due_date)}</td>
            <td>${b.paid ? '' : b.student_notified_at
              ? '<span class="muted">Landlord notified</span>'
              : `<button class="btn btn-small" data-action="notify-paid" data-id="${b.id}">I've paid</button>`}</td></tr>`).join('')}
          </tbody></table>`;
          
  } catch (err) { toast(err.message, 'error'); }
}
// Student presses "I've paid" -> the landlord gets an email
async function notifyPaid(id) {
  try {
    await api('POST', `/bills/${id}/notify-paid`);
    toast('Your landlord was notified');
    loadBills();
  } catch (err) { toast(err.message, 'error'); }
}
// One receipt that lists every bill marked Paid
async function openReceipt() {
  const paid = myBills.filter((b) => b.paid);
  if (!paid.length) return toast('No paid bills yet', 'error');
  let card = {};
  try { card = await api('GET', '/contact'); } catch (err) { /* the receipt still works without it */ }
  showReceiptAll(paid, { dorm: card.dorm_name, landlord: card.landlord_name, student: me.full_name, room: me.room_number, studentId: me.id });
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
async function loadSchedule() {
  try {
    schedule = await api('GET', '/schedule');
    renderCalendar();
  } catch (err) { toast(err.message, 'error'); }
}


function allPayments() {
  const fromLandlord = myBills.map((b) => ({
   own: false, id: b.id, name: b.bill_type || billCategory(b), amount: billAmount(b), due_date: b.due_date, paid: b.paid,
  }));
  const fromStudent = schedule.map((p) => ({
    own: true, id: p.id, name: p.name, amount: p.amount, due_date: p.due_date, paid: p.paid,
  }));
  return fromLandlord.concat(fromStudent);
}


function paymentStatus(p) {
  if (p.paid) return 'paid';
  return p.due_date < todayISO() ? 'overdue' : 'upcoming';
}

function renderCalendar() {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}`; 
  
  const payments = allPayments();

  document.getElementById('calendar-month').textContent =
    calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

 
    
  const firstWeekday = new Date(year, month, 1).getDay();     
  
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
  if (!(await confirmDialog('Delete this payment schedule?'))) return;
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
  document.getElementById('export-csv').addEventListener('click', showExpenseStatement);
    document.getElementById('receipt-all').addEventListener('click', openReceipt);
      document.getElementById('bill-table').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="notify-paid"]');
    if (btn) notifyPaid(btn.dataset.id);
  });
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