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

// Chart colors (one color per expense category)
const CATEGORY_COLORS = {
  'Food': '#a57f61', 'Needs': '#9a643e', 'Wants': '#997740', 'Needs to Pay': '#63460e',
};

// ---------- LOGIN TOKEN (kept in the browser) ----------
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
function toast(message, type) {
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