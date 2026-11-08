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
    renderBills();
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
    <thead><tr><th>Student</th><th>Due</th><th>Rent</th><th>Utilities</th><th>Total</th><th>Status</th><th></th></tr></thead>
    <tbody>${shown.map((b) => `
      <tr>
        <td><b>${esc(b.student_name)} · Rm ${esc(b.room_number)}</b></td>
        <td>${esc(b.due_date)}</td><td>${peso(b.rent)}</td><td>${peso(b.utilities)}</td>
        <td><b>${peso(b.rent + b.utilities)}</b></td>
        <td>${statusPill(b.paid, b.due_date)}</td>
        <td class="right nowrap">
          <button class="btn btn-small" data-action="toggle-paid" data-id="${b.id}">${b.paid ? '↩ Mark unpaid' : '✔ Mark paid'}</button>
          <button class="btn btn-small btn-danger" data-action="delete-bill" data-id="${b.id}">Delete</button>
        </td>
      </tr>`).join('')}
    </tbody></table>`;
}

async function addBill(event) {
  event.preventDefault();
  try {
    await api('POST', '/bills', {
      studentId: document.getElementById('bill-student').value,
      rent: document.getElementById('bill-rent').value,
      utilities: document.getElementById('bill-utilities').value,
      dueDate: document.getElementById('bill-due').value,
    });
    document.getElementById('bill-rent').value = '';
    document.getElementById('bill-utilities').value = '';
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
  if (!confirm('Delete this bill?')) return;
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
  if (!confirm(`Permanently delete ${student.full_name}'s account and all their data?`)) return;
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
  if (!confirm('Delete this announcement?')) return;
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

// ---------- BUTTONS AND EVENTS ----------
function setupButtons() {
  document.querySelector('a[href="#l-feedback"]').addEventListener('click', () => {
  setSeenId(me.id, 'feedback', newestFeedbackId);
  showBadge('badge-feedback', 0);
});
setInterval(loadFeedback, 15000);
  document.getElementById('logout-btn').addEventListener('click', logout);
  document.getElementById('bill-form').addEventListener('submit', addBill);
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
