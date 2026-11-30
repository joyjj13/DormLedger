// ============================================================
// api.js - small helper functions used by EVERY page
// REQUIREMENT: JavaScript - Fetch API calls to the Express backend
//
// Load this file first in every page:  <script src="api.js"></script>
// ============================================================

// Same lists as constants.js (used for the dropdown menus)
const EXPENSE_CATEGORIES = ['Food', 'Needs', 'Wants', 'Needs to Pay'];

// Expense Type choices that appear after the student picks a category
// (Expenses page). You can add or rename types here.
const EXPENSE_TYPES = {
  'Food': ['Breakfast', 'Lunch', 'Dinner', 'Snacks', 'Drinks', 'Groceries'],
  'Needs': ['Transportation', 'School Supplies', 'Printing', 'Load / Data', 'Toiletries', 'Laundry', 'Medicine'],
  'Wants': ['Milk Tea / Coffee', 'Movies', 'Shopping', 'Games', 'Hangout', 'Subscriptions'],
  'Needs to Pay': ['Dorm Rent', 'Electricity Bill', 'Water Bill', 'Internet Bill', 'Other Bills'],
};

// Bills the landlord can create (Add rent & utility bill form)
const BILL_TYPES = {
  'Rent': ['Dorm Rent', 'Apartment Rent'],
  'Utilities Bill': ['Electricity', 'Water', 'WiFi'],
};

// One bill = ONE category. (Old bills made before this change may still hold both amounts.)
function billCategory(b) {
  if (b.rent > 0 && b.utilities > 0) return 'Rent & Utilities';   // old combined bill
  return b.rent > 0 ? 'Rent' : 'Utilities Bill';
}
function billType(b) { return b.bill_type || '—'; }
function billAmount(b) { return b.rent + b.utilities; }

// Payment types for the Calendar page
const PAYMENT_TYPES = ['Dorm Rent', 'Electricity Bill', 'Water Bill', 'Internet Bill', 'Other Bills'];

// Old category names from earlier versions -> the group they now belong to
const LEGACY_CATEGORIES = {
  Rent: 'Needs to Pay', Electricity: 'Needs to Pay', Water: 'Needs to Pay',
  School: 'Needs', Transportation: 'Needs', Other: 'Wants',
};
function normalizeCategory(category) {
  return EXPENSE_CATEGORIES.includes(category) ? category : (LEGACY_CATEGORIES[category] || 'Needs');
}
const FEEDBACK_CATEGORIES = ['Maintenance', 'Facilities', 'Cleanliness', 'Management', 'WiFi & Utilities', 'General'];
const ANNOUNCEMENT_TAGS = ['General', 'Maintenance', 'Payment', 'Rules', 'Urgent', 'Event'];


function cssColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const CATEGORY_COLORS = {
  'Food': cssColor('--chart-1'),
  'Needs': cssColor('--chart-2'),
  'Wants': cssColor('--chart-3'),
  'Needs to Pay': cssColor('--chart-4'),
};


function getToken() { return localStorage.getItem('dormledge_token'); }
function getToken() { return localStorage.getItem('dormledge_token'); }
function saveToken(token) { localStorage.setItem('dormledge_token', token); }
function logout() {
  localStorage.removeItem('dormledge_token');
  window.location.href = 'login.html';
}

// ---------- api(): talk to the backend ----------
// Example: const list = await api('GET', '/expenses');
//          await api('POST', '/expenses', { name: 'Lunch', amount: 80 });
// If the server answers with an error, this throws it so we can show a message.
async function api(method, path, body) {
  const options = { method, headers: { 'Content-Type': 'application/json' } };
  const token = getToken();
  if (token) options.headers.Authorization = 'Bearer ' + token; // proves who we are
  if (body !== undefined) options.body = JSON.stringify(body);

  const response = await fetch('/api' + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// ---------- PAGE GUARD ----------
// Call at the top of student.js / landlord.js.
// - Not logged in?  -> go to login page
// - Wrong role?     -> go to the correct portal
async function requireLogin(role) {
  if (!getToken()) { window.location.href = 'login.html'; return null; }
  try {
    const user = await api('GET', '/auth/me');
    if (user.role !== role) {
      window.location.href = user.role === 'landlord' ? 'landlord.html' : 'student.html';
      return null;
    }
    return user;
  } catch (err) {
    logout(); // token is old or the account was deleted
    return null;
  }
}

// ---------- SMALL HELPERS ----------
// Show money like ₱1,250.00
function peso(n) {
  return '₱' + (Number(n) || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Today's date as YYYY-MM-DD (using the user's own timezone)
function todayISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// "2026-11" -> "Nov 2026"
function monthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

// SQLite saves times in UTC like "2026-11-08 10:30:00". Make it readable.
function niceDate(text) {
  return new Date(text.replace(' ', 'T') + 'Z').toLocaleString();
}

// SECURITY: turn special characters into safe text before putting user input into HTML.
// This stops people from typing <script> tags into the website (XSS attack).
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Show a star rating like ★★★☆☆
function stars(n) {
  let html = '<span class="stars">';
  for (let i = 1; i <= 5; i++) html += i <= n ? '<span class="on">★</span>' : '★';
  return html + '</span>';
}

// Paid / Unpaid / Overdue label for a bill
function statusPill(paid, dueDate) {
  if (paid) return '<span class="pill paid">Paid</span>';
  if (dueDate < todayISO()) return '<span class="pill overdue">Overdue</span>';
  return '<span class="pill unpaid">Unpaid</span>';
}

// Small message at the bottom-right of the screen
function toast(message, type) 
{
  let area = document.getElementById('toast-area');
  if (!area) {
    area = document.createElement('div');
    area.id = 'toast-area';
    document.body.appendChild(area);
  }
  const box = document.createElement('div');
  box.className = 'toast' + (type === 'error' ? ' error' : '');
  box.textContent = message;
  area.appendChild(box);
  setTimeout(() => box.remove(), 3500);
}
// "Are you sure?" pop-up (replaces the browser's "localhost says" box). Gives back true or false.
function confirmDialog(message, okText = 'Delete') {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.innerHTML = `
      <div class="confirm-box" role="dialog" aria-modal="true">
        <h3>Are you sure?</h3>
        <p>${esc(message)}</p>
        <div class="confirm-actions">
          <button type="button" class="btn" id="confirm-no">Cancel</button>
          <button type="button" class="btn btn-danger" id="confirm-yes">${esc(okText)}</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    const done = (answer) => { document.removeEventListener('keydown', onKey); overlay.remove(); resolve(answer); };
    document.addEventListener('keydown', onKey);
    overlay.querySelector('#confirm-no').addEventListener('click', () => done(false));
    overlay.querySelector('#confirm-yes').addEventListener('click', () => done(true));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) done(false); });
    overlay.querySelector('#confirm-no').focus();
  });
}
// Fill a <select> dropdown with options from a list
function fillSelect(selectId, list, selected) {
  document.getElementById(selectId).innerHTML = list
    .map((item) => `<option value="${esc(item)}" ${item === selected ? 'selected' : ''}>${esc(item)}</option>`)
    .join('');
}

// Build the "feedback wall" cards (used by BOTH the student and landlord pages)
function feedbackWallHTML(list) {
  if (!list.length) return '<div class="empty">No feedback yet.</div>';
  const average = list.reduce((sum, f) => sum + f.rating, 0) / list.length;
  const cards = list.map((f) => `
    <div class="list-item">
      <div class="top">${stars(f.rating)} <span class="pill tag">${esc(f.category)}</span>
        <span class="muted" style="font-size:11px">${esc(new Date(f.created_at.replace(' ', 'T') + 'Z').toLocaleDateString())}</span></div>
      <p style="color:var(--text)">${esc(f.message)}</p>
      <div class="date">${f.anonymous ? '🕶 Anonymous boarder' : '👤 ' + esc(f.author_name) + (f.room_number ? ' · Room ' + esc(f.room_number) : '')}
        ${f.is_mine ? ' <span class="pill tag">You</span>' : ''}</div>
    </div>`).join('');
  return `<p class="muted" style="margin-bottom:14px">${stars(Math.round(average))}
            <b style="color:var(--text)">${average.toFixed(1)}</b> average from ${list.length} review${list.length > 1 ? 's' : ''}</p>
          <div class="feedback-grid">${cards}</div>`;
}


function getSeenId(userId, type) {
  return Number(localStorage.getItem(`dormledge_seen_${type}_${userId}`)) || 0;
}


function setSeenId(userId, type, id) {
  localStorage.setItem(`dormledge_seen_${type}_${userId}`, String(id));
}


function showBadge(badgeId, count) {
  const badge = document.getElementById(badgeId);
  badge.textContent = count;
  badge.style.display = count > 0 ? '' : 'none';
}


function newestId(list) {
  return list.reduce((max, item) => Math.max(max, item.id), 0);
}

// ---------- MOBILE MENU (hamburger) ----------
// Opens and closes the sidebar drawer on phones.
function setupMobileMenu() {
  const menuBtn = document.getElementById('menu-btn');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('menu-backdrop');
  if (!menuBtn || !sidebar || !backdrop) return;     // this page has no menu

  function openMenu() {
    sidebar.classList.add('open');
    backdrop.classList.add('show');
    menuBtn.setAttribute('aria-expanded', 'true');
  }
  function closeMenu() {
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
    menuBtn.setAttribute('aria-expanded', 'false');
  }

  menuBtn.addEventListener('click', () => (sidebar.classList.contains('open') ? closeMenu() : openMenu()));
  backdrop.addEventListener('click', closeMenu);                      // tap the dark area
  sidebar.querySelectorAll('.nav-link').forEach((link) => link.addEventListener('click', closeMenu)); // tap a link
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });              // Esc key
  window.addEventListener('resize', () => { if (window.innerWidth > 800) closeMenu(); });             // back to desktop size
}
document.addEventListener('DOMContentLoaded', setupMobileMenu);

// ---------- RECEIPT (printable proof of payment) ----------
// Turn "2026-11-05" or "2026-11-30T03:15:00.000Z" into "November 5, 2026"
function receiptDate(text) {
  if (!text) return '—';
  const d = new Date(text.length === 10 ? text + 'T00:00:00' : text);
  return d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
}

// bill = one PAID bill row.   info = { dorm, landlord, student, room }
function showReceipt(bill, info) {
  const receiptNo = 'DL-' + String(bill.id).padStart(5, '0');
  const overlay = document.createElement('div');
  overlay.className = 'receipt-overlay';
  overlay.innerHTML = `
    <div class="receipt-box">
      <div class="receipt-paper" id="receipt-paper">
        <div class="receipt-head">
          <h2>${esc(info.dorm || 'Dormitory')}</h2>
          <p>Official Receipt</p>
        </div>
        <div class="receipt-row"><span>Receipt No.</span><b>${receiptNo}</b></div>
        <div class="receipt-row"><span>Date paid</span><b>${esc(receiptDate(bill.paid_at || bill.due_date))}</b></div>
        <div class="receipt-row"><span>Received from</span><b>${esc(info.student)}</b></div>
        <div class="receipt-row"><span>Room</span><b>${esc(info.room || '—')}</b></div>
        <hr>
        <div class="receipt-row"><span>Category</span><b>${esc(billCategory(bill))}</b></div>
        <div class="receipt-row"><span>Type</span><b>${esc(billType(bill))}</b></div>
        <div class="receipt-row"><span>Due date</span><b>${esc(receiptDate(bill.due_date))}</b></div>
        <div class="receipt-total"><span>Amount paid</span><b>${peso(billAmount(bill))}</b></div>
        <div class="receipt-stamp">PAID</div>
        <div class="receipt-sign">
          <div class="line"></div>
          <span>${esc(info.landlord || 'Landlord')}<br>Landlord / Authorized signature</span>
        </div>
        <p class="receipt-note">Thank you! Please keep this receipt for your records.</p>
      </div>
      <div class="receipt-actions">
        <button type="button" class="btn" id="receipt-print">Print / Save as PDF</button>
        <button type="button" class="btn" id="receipt-close">Close</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('#receipt-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });   // click the dark area
  overlay.querySelector('#receipt-print').addEventListener('click', () => window.print());
}
// ---------- ICONS (small drawings, same style everywhere, work offline) ----------
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10 21h4"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  wallet: '<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 14h2"/>',
  download: '<path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  building: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  check: '<path d="M5 13l4 4L19 7"/>',
};
// ONE receipt for ALL the bills a student has already paid.
// paidBills = every bill with paid = 1.   info = { dorm, landlord, student, room, studentId }
function showReceiptAll(paidBills, info) {
  const list = [...paidBills].sort((a, b) => (a.paid_at || a.due_date).localeCompare(b.paid_at || b.due_date));
  const total = list.reduce((sum, b) => sum + billAmount(b), 0);
  const receiptNo = 'DL-' + String(info.studentId || 0).padStart(5, '0') + '-' + todayISO().replace(/-/g, '');
  const overlay = document.createElement('div');
  overlay.className = 'receipt-overlay';
  overlay.innerHTML = `
    <div class="receipt-box wide">
      <div class="receipt-paper wide" id="receipt-paper">
        <div class="receipt-head">
          <h2>${esc(info.dorm || 'Dormitory')}</h2>
          <p>Official Receipt</p>
        </div>
        <div class="receipt-row"><span>Receipt No.</span><b>${receiptNo}</b></div>
        <div class="receipt-row"><span>Date issued</span><b>${esc(receiptDate(todayISO()))}</b></div>
        <div class="receipt-row"><span>Received from</span><b>${esc(info.student)}</b></div>
        <div class="receipt-row"><span>Room</span><b>${esc(info.room || '—')}</b></div>
        <table class="receipt-list">
          <thead><tr><th>Date paid</th><th>Payment</th><th class="r">Amount</th></tr></thead>
          <tbody>${list.map((b) => `
            <tr><td>${esc(receiptDate(b.paid_at || b.due_date))}</td>
              <td>${esc(billCategory(b))}${billType(b) !== '—' && billType(b) !== billCategory(b) ? ' · ' + esc(billType(b)) : ''}</td>
              <td class="r">${peso(billAmount(b))}</td></tr>`).join('')}
          </tbody>
        </table>
                <div class="receipt-total">
          <span>Total paid (${list.length} bill${list.length === 1 ? '' : 's'})</span><b>${peso(total)}</b>
          <div class="receipt-stamp">PAID</div>
        </div>
        <div class="receipt-sign">
          <div class="line"></div>
          <span>${esc(info.landlord || 'Landlord')}<br>Landlord / Authorized signature</span>
        </div>
        <p class="receipt-note">Thank you! Please keep this receipt for your records.</p>
      </div>
      <div class="receipt-actions">
        <button type="button" class="btn" id="receipt-print">Print / Save as PDF</button>
        <button type="button" class="btn" id="receipt-close">Close</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  const close = () => overlay.remove();
  overlay.querySelector('#receipt-close').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.querySelector('#receipt-print').addEventListener('click', () => window.print());
}
// icon('check') gives back the drawing, ready to put inside HTML text
function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

// Fill every <span data-icon="name"></span> that is written in the HTML
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
});