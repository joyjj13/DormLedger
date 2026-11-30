// ============================================================
// landlord.js - everything that happens on the LANDLORD PORTAL
// REQUIREMENT: JavaScript - Fetch API, DOM updates, events, CRUD
//
// Same idea as student.js:
//   load...() = ask the backend for data, then render it on the page.
//   Buttons = send a change to the backend, then reload the data.
// ============================================================

let me;                 // the logged-in landlord
let students = [];      // students of this dorm
let bills = [];         // bills of this dorm
let billFilter = 'all'; // 'all', 'unpaid' or 'paid'
let newestFeedbackId = 0;

// ---------- START ----------
async function init() {
  me = await requireLogin('landlord');
  if (!me) return;

  document.getElementById('user-name').textContent = me.full_name;
  document.getElementById('user-role').textContent = 'Landlord · ' + (me.dorm_name || '');
  document.getElementById('subtitle').textContent = `${me.dorm_name} · track payments, peak months and boarder notices`;

  fillSelect('an-tag', ANNOUNCEMENT_TAGS, 'General');
  document.getElementById('bill-due').value = todayISO();
  fillBillOptions('bill-category', Object.keys(BILL_TYPES), 'Select category');
  fillBillTypes('');
  setupButtons();

  // Students must load first because the bill table and the bill form use their names
  await loadStudents();
  loadBills();
  loadDashboard();
  loadAnnouncements();
  loadContact();
  loadFeedback();
}

// ---------- DASHBOARD (KPIs and chart) ----------
async function loadDashboard() {
  try {
    const r = await api('GET', '/reports/landlord');
    const monthText = (m) => (m ? monthLabel(m.month) : '—');
    const monthTotal = (m) => (m ? peso(m.rent + m.utilities) : 'No bills yet');
    const cards = [
      ['Total collected', peso(r.collected), `${r.paidCount} paid bill${r.paidCount === 1 ? '' : 's'}`, 'tone-green'],
      ['Unpaid bills', peso(r.outstanding), `${r.unpaidCount} outstanding`, 'tone-red'],
      ['Collection rate', r.collectionRate.toFixed(1) + '%', `of ${peso(r.receivables)} billed`, 'tone-blue'],
      ['Active boarders', r.activeBoarders, `${r.movedOut} moved out`, ''],
      ['Peak bill month', monthText(r.peak), monthTotal(r.peak), 'tone-yellow'],
      ['Lowest bill month', monthText(r.lowest), monthTotal(r.lowest), 'tone-primary'],
    ];
    document.getElementById('kpis').innerHTML = cards
      .map((c) => `<div class="card kpi ${c[3]}"><div class="label">${c[0]}</div><div class="value">${c[1]}</div><div class="hint">${c[2]}</div></div>`)
      .join('');
    document.getElementById('badge-unpaid').textContent = r.unpaidCount;
    drawMonthlyChart('chart-monthly', r.monthly);
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- BILLS ----------
async function loadBills() {
  try {
    bills = await api('GET', '/bills');
    fillExportMonths();
    renderBills();
    renderMonthlyRecord();
  } catch (err) { toast(err.message, 'error'); }
}

function renderBills() {
  // Apply the All / Unpaid / Paid filter
  const shown = bills.filter((b) => billFilter === 'all' || (billFilter === 'paid') === !!b.paid);
  const box = document.getElementById('bill-table');
  if (!shown.length) {
    box.innerHTML = `<div class="empty">No bills${billFilter !== 'all' ? ' marked ' + billFilter : ''}.</div>`;
    return;
  }
  box.innerHTML = `<table style="min-width:680px">
    <thead><tr><th>Student</th><th>Due</th><th>Category</th><th>Type</th><th class="right">Amount</th><th>Status</th><th></th></tr></thead>
    <tbody>${shown.map((b) => `
      <tr>
        <td><b>${esc(b.student_name)} · Rm ${esc(b.room_number)}</b></td>
        <td>${esc(b.due_date)}</td><td>${esc(billCategory(b))}</td><td>${esc(billType(b))}</td>
        <td class="right"><b>${peso(billAmount(b))}</b></td>
        <td>${statusPill(b.paid, b.due_date)}</td>
        <td class="right nowrap">
           <button class="btn btn-small" data-action="toggle-paid" data-id="${b.id}">${b.paid ? '↩ Mark unpaid' : '✔ Mark paid'}</button>
          <button class="btn btn-small btn-danger" data-action="delete-bill" data-id="${b.id}">Delete</button>
        </td>
      </tr>`).join('')}
    </tbody></table>`;
}
// Fill a dropdown: a "Select..." option first, then the choices
function fillBillOptions(selectId, list, placeholder) {
  document.getElementById(selectId).innerHTML = `<option value="">${esc(placeholder)}</option>` +
    list.map((item) => `<option value="${esc(item)}">${esc(item)}</option>`).join('');
}
// When the landlord picks a Category, show only the types that belong to it
function fillBillTypes(category) {
  fillBillOptions('bill-type', BILL_TYPES[category] || [], category ? 'Select expense type' : 'Select a category first');
}
async function addBill(event) {
  event.preventDefault();
  try {
    await api('POST', '/bills', {
      studentId: document.getElementById('bill-student').value,
            category: document.getElementById('bill-category').value,
      type: document.getElementById('bill-type').value,
      amount: document.getElementById('bill-amount').value,
      dueDate: document.getElementById('bill-due').value,
    });
    document.getElementById('bill-amount').value = '';
    toast('Bill added');
    loadBills();
    loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
}

async function togglePaid(id) {
  const bill = bills.find((b) => b.id === id);
  try {
    await api('PATCH', `/bills/${id}/paid`, { paid: !bill.paid });
    loadBills();
    loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteBill(id) {
  if (!(await confirmDialog('Delete this bill?'))) return;
  try {
    await api('DELETE', '/bills/' + id);
    toast('Bill deleted');
    loadBills();
    loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- STUDENTS ----------
async function loadStudents() {
  try {
    students = await api('GET', '/students');
    renderStudents();
  } catch (err) { toast(err.message, 'error'); }
}

function renderStudents() {
  const active = students.filter((s) => !s.moved_out);
  document.getElementById('badge-students').textContent = active.length;

  // Dropdown in the "Add bill" form lists only students who still live here
  document.getElementById('bill-student').innerHTML = active.length
    ? active.map((s) => `<option value="${s.id}">${esc(s.full_name)} — Room ${esc(s.room_number)}</option>`).join('')
    : '<option value="">No active students</option>';

  document.getElementById('student-list').innerHTML = students.length
    ? students.map((s) => `
        <div class="list-item student-card ${s.moved_out ? 'moved' : ''}" style="margin:0">
          <div class="top"><div><b>${esc(s.full_name)}</b><div class="muted" style="font-size:12px">${esc(s.email)}</div></div>
            <span class="pill tag">Rm ${esc(s.room_number)}</span></div>
          <div class="buttons">
            <button class="btn btn-small" data-action="toggle-moved" data-id="${s.id}">${s.moved_out ? '↩ Restore' : 'Mark moved out'}</button>
            ${s.moved_out ? `<button class="btn btn-small btn-danger" data-action="delete-student" data-id="${s.id}">Delete account</button>` : ''}
          </div>
        </div>`).join('')
    : `<div class="empty" style="grid-column:1/-1">No students have registered under ${esc(me.dorm_name)} yet.</div>`;
}

async function toggleMovedOut(id) {
  const student = students.find((s) => s.id === id);
  try {
    await api('PATCH', `/students/${id}/moved-out`, { movedOut: !student.moved_out });
    await loadStudents();
    loadDashboard();
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteStudent(id) {
  const student = students.find((s) => s.id === id);
  if (!(await confirmDialog(`Permanently delete ${student.full_name}'s account and all their data?`))) return;
  try {
    await api('DELETE', '/students/' + id);
    toast('Student account deleted');
    await loadStudents();
    loadBills();
    loadDashboard();
    loadFeedback();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- ANNOUNCEMENTS ----------
async function loadAnnouncements() {
  try {
    const list = await api('GET', '/announcements');
    document.getElementById('announcement-list').innerHTML = list.length
      ? list.map((n) => `
          <div class="list-item">
            <div class="top"><b>${esc(n.title)}</b>
              <span><span class="pill tag">${esc(n.tag)}</span>
              <button class="btn btn-small btn-danger" data-action="delete-announcement" data-id="${n.id}">Delete</button></span></div>
            <p>${esc(n.content)}</p><div class="date">${esc(niceDate(n.created_at))}</div>
          </div>`).join('')
      : '<div class="empty">No announcements posted yet.</div>';
  } catch (err) { toast(err.message, 'error'); }
}

async function postAnnouncement(event) {
  event.preventDefault();
  try {
    await api('POST', '/announcements', {
      title: document.getElementById('an-title').value,
      tag: document.getElementById('an-tag').value,
      content: document.getElementById('an-content').value,
    });
    document.getElementById('an-title').value = '';
    document.getElementById('an-content').value = '';
    toast('Announcement posted');
    loadAnnouncements();
  } catch (err) { toast(err.message, 'error'); }
}

async function deleteAnnouncement(id) {
  if (!(await confirmDialog('Delete this announcement?'))) return;
  try {
    await api('DELETE', '/announcements/' + id);
    loadAnnouncements();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- CONTACT INFORMATION ----------
const CONTACT_FIELDS = ['dormName', 'dormLocation', 'phone', 'gcash', 'facebook', 'officeLocation', 'consultationHours'];

async function loadContact() {
  try {
    const c = await api('GET', '/contact');
    // The server uses snake_case names; the form uses camelCase names
    const values = {
      dormName: c.dorm_name, dormLocation: c.dorm_location, phone: c.phone, gcash: c.gcash,
      facebook: c.facebook, officeLocation: c.office_location, consultationHours: c.consultation_hours,
    };
    CONTACT_FIELDS.forEach((f) => (document.getElementById('c-' + f).value = values[f] || ''));
  } catch (err) { toast(err.message, 'error'); }
}

async function saveContact(event) {
  event.preventDefault();
  const body = {};
  CONTACT_FIELDS.forEach((f) => (body[f] = document.getElementById('c-' + f).value));
  try {
    await api('PUT', '/contact', body);
    me.dorm_name = body.dormName.trim();
    document.getElementById('user-role').textContent = 'Landlord · ' + me.dorm_name;
    toast('Contact info saved');
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- FEEDBACK ----------
async function loadFeedback() {
  try {
    const list = await api('GET', '/feedback');
   newestFeedbackId = newestId(list);
const seen = getSeenId(me.id, 'feedback');
showBadge('badge-feedback', list.filter((f) => f.id > seen).length);
    document.getElementById('feedback-wall').innerHTML = feedbackWallHTML(list);
  } catch (err) { toast(err.message, 'error'); }
}
// ---------- CSV DOWNLOADS (earnings report) ----------
// Turn a list of rows into a .csv file and download it (it opens in Excel).
function downloadCSV(filename, rows) {
  const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
  const text = rows.map((row) => row.map(quote).join(',')).join('\r\n');
  // "\uFEFF" at the start lets Excel read the file correctly
  const blob = new Blob(['\uFEFF' + text], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

// Fill the month dropdown next to "Bills (CSV)" with the months that have bills
function fillExportMonths() {
  const select = document.getElementById('export-month');
  const wanted = select.value || todayISO().slice(0, 7);   // first time: this month
  const months = [...new Set(bills.map((b) => b.due_date.slice(0, 7)))].sort().reverse();
  select.innerHTML = '<option value="all">All months</option>' +
    months.map((m) => `<option value="${m}">${esc(monthLabel(m))}</option>`).join('');
  select.value = months.includes(wanted) ? wanted : 'all';
}

// 1) MONTHLY REPORT: one row per month so the landlord can compare month to month
function exportMonthlySummary() {
  if (!bills.length) return toast('No bills to export yet', 'error');

  // group the bills by the month of their due date, e.g. "2026-11"
  const months = {};
  bills.forEach((b) => {
    const key = b.due_date.slice(0, 7);
    if (!months[key]) months[key] = { rent: 0, utilities: 0, collected: 0, outstanding: 0, paid: 0, unpaid: 0 };
    const m = months[key];
    m.rent += b.rent;
    m.utilities += b.utilities;
    if (b.paid) { m.collected += b.rent + b.utilities; m.paid++; }
    else { m.outstanding += b.rent + b.utilities; m.unpaid++; }
  });

  const rows = [['Month', 'Rent billed', 'Utilities billed', 'Total billed', 'Collected (earnings)', 'Outstanding (unpaid)',
                 'Collection rate %', 'Paid bills', 'Unpaid bills', 'Earnings change vs previous month', 'Earnings change %']];
  let previous = null;   // earnings of the month before (oldest month has none)
  Object.keys(months).sort().forEach((key) => {
    const m = months[key];
    const total = m.rent + m.utilities;
    rows.push([
      monthLabel(key), m.rent.toFixed(2), m.utilities.toFixed(2), total.toFixed(2),
      m.collected.toFixed(2), m.outstanding.toFixed(2),
      total > 0 ? ((m.collected / total) * 100).toFixed(1) : '0.0',
      m.paid, m.unpaid,
      previous === null ? '' : (m.collected - previous).toFixed(2),
      previous ? (((m.collected - previous) / previous) * 100).toFixed(1) : '',
    ]);
    previous = m.collected;
  });
  downloadCSV(`dormledge-monthly-report-${todayISO()}.csv`, rows);
}

// 2) BILLS LIST: every bill of the chosen month (or all months)
function exportBills() {
  const month = document.getElementById('export-month').value;   // "all" or "2026-11"
  const list = bills
    .filter((b) => month === 'all' || b.due_date.startsWith(month))
    .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.student_name.localeCompare(b.student_name));
  if (!list.length) return toast('No bills for that month', 'error');

  const rows = [['Student', 'Room', 'Due date', 'Category', 'Type', 'Amount', 'Status']];
  list.forEach((b) => rows.push([
    b.student_name, b.room_number, b.due_date, billCategory(b), billType(b), (b.rent + b.utilities).toFixed(2),
    b.paid ? 'Paid' : (b.due_date < todayISO() ? 'Overdue' : 'Unpaid'),
  ]));
  downloadCSV(`dormledge-bills-${month === 'all' ? 'all-months' : month}.csv`, rows);
}
// ---------- MONTHLY EARNINGS RECORD (what the landlord actually earned each month) ----------
// Earnings = bills marked Paid. Unpaid bills are shown separately as "still to collect".
function monthlyRecord() {
  const months = {};
  bills.forEach((b) => {
    const key = b.due_date.slice(0, 7);                       // e.g. "2026-11"
    if (!months[key]) months[key] = { key, rent: 0, utilities: 0, unpaidAmount: 0, paid: 0, unpaid: 0 };
    const m = months[key];
    if (b.paid) { m.rent += b.rent; m.utilities += b.utilities; m.paid++; }
    else { m.unpaidAmount += b.rent + b.utilities; m.unpaid++; }
  });
  const list = Object.values(months).sort((a, b) => a.key.localeCompare(b.key));   // oldest first
  list.forEach((m, i) => {
    m.total = m.rent + m.utilities;
    const before = i > 0 ? list[i - 1].total : null;          // earnings of the month before
    m.change = before === null ? null : m.total - before;
    m.changePct = before ? (m.change / before) * 100 : null;
  });
  return list;
}

// the month with the biggest value of one field (rent, utilities or total); ignores months with 0
function bestMonth(list, field) {
  let best = null;
  list.forEach((m) => { if (m[field] > 0 && (!best || m[field] > best[field])) best = m; });
  return best;
}

// "▲ ₱1,200.00 (+8.5%)" in green, "▼ ..." in red
function changeHTML(m) {
  if (m.change === null) return '<span class="muted">first month</span>';
  if (m.change === 0) return '<span class="muted">no change</span>';
  const up = m.change > 0;
  const pct = m.changePct === null ? '' : ` (${up ? '+' : ''}${m.changePct.toFixed(1)}%)`;
  return `<span class="${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${peso(Math.abs(m.change))}${pct}</span>`;
}

function renderMonthlyRecord() {
  const list = monthlyRecord();
  const table = document.getElementById('record-table');
  const chips = document.getElementById('record-chips');
  if (!table || !chips) return;
  if (!list.length) {
    chips.innerHTML = '';
    table.innerHTML = '<div class="empty">Add bills to see your monthly earnings.</div>';
    return;
  }
  const topTotal = bestMonth(list, 'total');
  const topRent = bestMonth(list, 'rent');
  const topUtil = bestMonth(list, 'utilities');
  const chip = (label, m, field) => m
    ? `<div class="record-chip"><span>${label}</span><b>${esc(monthLabel(m.key))}</b><small>${peso(m[field])}</small></div>` : '';
  chips.innerHTML = chip('Highest earnings', topTotal, 'total') + chip('Highest rent', topRent, 'rent') + chip('Highest utilities', topUtil, 'utilities');

  const mark = (m, best, field) => (best && best.key === m.key ? `<b class="best">${peso(m[field])}</b>` : peso(m[field]));
  table.innerHTML = `<table>
    <thead><tr><th>Month</th><th class="right">Rent</th><th class="right">Utilities</th><th class="right">Total earned</th>
      <th class="right">Still unpaid</th><th class="right">vs last month</th></tr></thead>
    <tbody>${[...list].reverse().map((m) => `
      <tr><td><b>${esc(monthLabel(m.key))}</b><div class="muted small">${m.paid} paid · ${m.unpaid} unpaid</div></td>
        <td class="right">${mark(m, topRent, 'rent')}</td>
        <td class="right">${mark(m, topUtil, 'utilities')}</td>
        <td class="right">${mark(m, topTotal, 'total')}</td>
        <td class="right">${m.unpaidAmount > 0 ? peso(m.unpaidAmount) : '—'}</td>
        <td class="right">${changeHTML(m)}</td></tr>`).join('')}
    </tbody></table>`;
}

// ---------- PRINTABLE MONTHLY REPORT (same print setup as the receipt) ----------
function showMonthlyReport() {
  const list = monthlyRecord();
  if (!list.length) return toast('No bills yet', 'error');
  const sum = (field) => list.reduce((t, m) => t + m[field], 0);
  const overlay = document.createElement('div');
  overlay.className = 'receipt-overlay';
  overlay.innerHTML = `
    <div class="receipt-box report-box">
      <div class="receipt-paper report-paper" id="receipt-paper">
        <div class="receipt-head">
          <h2>${esc(me.dorm_name || 'Dormitory')}</h2>
          <p>Monthly Earnings Report</p>
        </div>
        <div class="receipt-row"><span>Landlord</span><b>${esc(me.full_name)}</b></div>
        <div class="receipt-row"><span>Printed on</span><b>${esc(receiptDate(todayISO()))}</b></div>
        <table class="report-table">
          <thead><tr><th>Month</th><th>Rent</th><th>Utilities</th><th>Total earned</th><th>Unpaid</th><th>vs last month</th></tr></thead>
          <tbody>${list.map((m) => `
            <tr><td>${esc(monthLabel(m.key))}</td><td>${peso(m.rent)}</td><td>${peso(m.utilities)}</td>
              <td><b>${peso(m.total)}</b></td><td>${m.unpaidAmount > 0 ? peso(m.unpaidAmount) : '—'}</td><td>${changeHTML(m)}</td></tr>`).join('')}
          </tbody>
          <tfoot><tr><td>All months</td><td>${peso(sum('rent'))}</td><td>${peso(sum('utilities'))}</td>
            <td>${peso(sum('total'))}</td><td>${peso(sum('unpaidAmount'))}</td><td></td></tr></tfoot>
        </table>
        <p class="receipt-note">Earnings = bills marked Paid. "Unpaid" is money still to collect.</p>
      </div>
      <div class="receipt-actions">
        <button type="button" class="btn" id="report-print">Print / Save as PDF</button>
        <button type="button" class="btn" id="report-close">Close</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.querySelector('#report-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#report-print').addEventListener('click', () => window.print());
}
// ---------- BUTTONS AND EVENTS ----------
function setupButtons() {
    document.getElementById('export-summary').addEventListener('click', showMonthlyReport);
  document.getElementById('export-bills').addEventListener('click', exportBills);
  document.querySelector('a[href="#l-feedback"]').addEventListener('click', () => {
  setSeenId(me.id, 'feedback', newestFeedbackId);
  showBadge('badge-feedback', 0);
});
setInterval(loadFeedback, 15000);
  document.getElementById('logout-btn').addEventListener('click', logout);
  document.getElementById('bill-form').addEventListener('submit', addBill);
  document.getElementById('bill-category').addEventListener('change', (e) => fillBillTypes(e.target.value));
  document.getElementById('contact-form').addEventListener('submit', saveContact);
  document.getElementById('announce-form').addEventListener('submit', postAnnouncement);

  // All / Unpaid / Paid tabs
  document.getElementById('bill-filter').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-filter]');
    if (!tab) return;
    billFilter = tab.dataset.filter;
    document.querySelectorAll('#bill-filter button').forEach((b) => b.classList.toggle('active', b === tab));
    renderBills();
  });

  // One listener for every button created inside the tables and lists
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const id = Number(button.dataset.id);
    const action = button.dataset.action;
    if (action === 'toggle-paid') togglePaid(id);
     if (action === 'delete-bill') deleteBill(id);
    if (action === 'toggle-moved') toggleMovedOut(id);
    if (action === 'delete-student') deleteStudent(id);
    if (action === 'delete-announcement') deleteAnnouncement(id);
  });
}

init();
