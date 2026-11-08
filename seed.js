// ============================================================
// seed.js - puts DEMO data in the database so the dashboards are not empty
//
// It runs automatically the first time the server starts (empty database).
// To reset the demo data any time, run:  npm run seed
//
// Demo logins (password for all: password123)
//   Landlord: landlord@demo.com
//   Students: maria@demo.com, juan@demo.com
// ============================================================
const bcrypt = require('bcryptjs');
const db = require('./db');

// Turn a Date into "YYYY-MM-DD"
function iso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function seedDemoData() {
  const hash = bcrypt.hashSync('password123', 10);
  const today = new Date();

  const addUser = db.prepare(`INSERT INTO users (role, full_name, email, password_hash, dorm_name, landlord_id, room_number, monthly_allowance)
                              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);

  // --- 1 landlord ---
  const landlordId = addUser.run('landlord', 'Aling Rosa Santos', 'landlord@demo.com', hash, 'Sunrise Dormitory', null, null, 0).lastInsertRowid;
  db.prepare(`INSERT INTO landlord_contacts VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    landlordId, 'Alangilan, Batangas City', '0917 123 4567', '0917 123 4567',
    'https://facebook.com/sunrisedorm', 'Ground floor, Sunrise Dormitory', 'Mon-Sat, 4PM-6PM');

  // --- 2 students ---
  const maria = addUser.run('student', 'Maria Dela Cruz', 'maria@demo.com', hash, null, landlordId, '204-B', 6000).lastInsertRowid;
  const juan = addUser.run('student', 'Juan Reyes', 'juan@demo.com', hash, null, landlordId, '101-A', 5000).lastInsertRowid;

  // --- expenses: one or two per day for the current month (for Maria) ---
  const names = [['Lunch', 'Food', 95], ['Jeepney fare', 'Transportation', 24], ['Printing', 'School', 40], ['Dinner', 'Food', 120], ['Load', 'Other', 50]];
  const addExpense = db.prepare('INSERT INTO expenses (student_id, name, amount, category, expense_date) VALUES (?, ?, ?, ?, ?)');
  for (let day = 1; day <= today.getDate(); day++) {
    const date = iso(new Date(today.getFullYear(), today.getMonth(), day));
    const a = names[day % names.length];
    const b = names[(day + 2) % names.length];
    addExpense.run(maria, a[0], a[2], a[1], date);
    addExpense.run(maria, b[0], b[2], b[1], date);
  }
  addExpense.run(juan, 'Groceries', 450, 'Food', iso(today));

  // --- budget targets for Maria ---
  const addTarget = db.prepare('INSERT INTO budget_targets (student_id, category, amount) VALUES (?, ?, ?)');
  [['Food', 2500], ['Transportation', 800], ['School', 700], ['Other', 500]].forEach((t) => addTarget.run(maria, t[0], t[1]));

  // --- bills: last 3 months + this month + next month, for both students ---
  const addBill = db.prepare('INSERT INTO bills (landlord_id, student_id, rent, utilities, due_date, paid, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (let offset = -3; offset <= 1; offset++) {
    const due = iso(new Date(today.getFullYear(), today.getMonth() + offset, 5));
    const paid = offset < 0 ? 1 : 0; // older bills are paid, current/next are unpaid
    const paidAt = paid ? new Date().toISOString() : null;
    addBill.run(landlordId, maria, 3000, 400 + offset * 20 + 60, due, paid, paidAt);
    addBill.run(landlordId, juan, 2800, 350 + (offset + 3) * 15, due, offset < -1 ? 1 : 0, offset < -1 ? paidAt : null);
  }

  // --- announcements ---
  const addNote = db.prepare('INSERT INTO announcements (landlord_id, title, tag, content) VALUES (?, ?, ?, ?)');
  addNote.run(landlordId, 'Water interruption this Saturday', 'Maintenance', 'There will be no water from 8AM to 12NN for tank cleaning. Please store water ahead of time.');
  addNote.run(landlordId, 'Rent is due every 5th', 'Payment', 'Please pay on or before the 5th of the month. You can pay by GCash and send the receipt.');

  // --- feedback ---
  const addFeedback = db.prepare('INSERT INTO feedback (landlord_id, student_id, rating, category, message, anonymous) VALUES (?, ?, ?, ?, ?, ?)');
  addFeedback.run(landlordId, maria, 5, 'Management', 'Very approachable landlady and quick to respond to concerns.', 0);
  addFeedback.run(landlordId, juan, 3, 'WiFi & Utilities', 'WiFi gets slow at night. Please check the router.', 1);
}

// Make a function the server can call: only seed when the database is empty
function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count === 0) {
    seedDemoData();
    console.log('Demo data added (landlord@demo.com / password123)');
  }
}

module.exports = { seedDemoData, seedIfEmpty };

// If you run "npm run seed", wipe the old data first and add fresh demo data
if (require.main === module) {
  ['feedback', 'announcements', 'bills', 'budget_targets', 'expenses', 'landlord_contacts', 'users']
    .forEach((table) => db.prepare(`DELETE FROM ${table}`).run());
  seedDemoData();
  console.log('Database reset with fresh demo data.');
}
