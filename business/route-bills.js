// ============================================================
// route-bills.js - rent & utility bills
//
//   GET    /api/bills/mine        (student)  my bills
//   GET    /api/bills             (landlord) all bills of my dorm
//   POST   /api/bills             (landlord) add a bill for a student
//   PATCH  /api/bills/:id/paid    (landlord) mark paid / unpaid
//   DELETE /api/bills/:id         (landlord) delete a bill
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');
const { BILL_TYPES } = require('./constants');
const { sendEmail, esc } = require('./mailer');
const router = asyncRouter();
router.use(requireLogin);

// ---------- STUDENT ----------
router.get('/mine', requireRole('student'), async (req, res) => {
  const rows = await db
        .prepare(`SELECT id, rent, utilities, bill_type, due_date, paid, paid_at, student_notified_at FROM bills
              WHERE student_id = ? ORDER BY due_date DESC`)
    .all(req.user.id);
  res.json(rows);
});
// Student presses "I've paid": remember it and email the landlord (the landlord still confirms with Mark Paid)
router.post('/:id/notify-paid', requireRole('student'), async (req, res) => {
  const info = await db
    .prepare(`SELECT b.id, b.rent, b.utilities, b.bill_type, b.due_date, b.paid, b.student_notified_at,
                     s.full_name AS student_name, s.room_number,
                     l.full_name AS landlord_name, l.email AS landlord_email
              FROM bills b
              JOIN users s ON s.id = b.student_id
              JOIN users l ON l.id = b.landlord_id
              WHERE b.id = ? AND b.student_id = ?`)
    .get(req.params.id, req.user.id);
  if (!info) return res.status(404).json({ error: 'Bill not found' });
  if (info.paid) return res.status(400).json({ error: 'This bill is already marked as paid' });
  if (info.student_notified_at) return res.status(400).json({ error: 'Your landlord was already notified' });

  await db.prepare('UPDATE bills SET student_notified_at = ? WHERE id = ?').run(new Date().toISOString(), info.id);

  const peso = (Number(info.rent) + Number(info.utilities)).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  sendEmail(
    info.landlord_email,
    `${info.student_name} says they paid: ${info.bill_type || 'Bill'} (PHP ${peso})`,
    'A student reported a payment',
    [
      `Hi <b>${esc(info.landlord_name)}</b>,`,
      `<b>${esc(info.student_name)}</b> (Room ${esc(info.room_number)}) says they paid this bill:`,
      `<b>Type:</b> ${esc(info.bill_type || 'Bill')}<br><b>Amount:</b> PHP ${peso}<br><b>Due date:</b> ${esc(info.due_date)}`,
      'Please check your payment, then open the Bills page in DormLedger and press <b>Mark paid</b> to confirm.',
    ]
  );
  res.json({ ok: true });
});

// ---------- LANDLORD ----------
router.get('/', requireRole('landlord'), async (req, res) => {
  // JOIN adds the student's name and room to every bill
  const rows = await db

        .prepare(`SELECT b.id, b.rent, b.utilities, b.bill_type, b.due_date, b.paid, b.paid_at,
                     u.full_name AS student_name, u.room_number
              FROM bills b JOIN users u ON u.id = b.student_id
              WHERE b.landlord_id = ? ORDER BY b.due_date DESC, b.id DESC`)
    .all(req.user.id);
  res.json(rows);
});

router.post('/', requireRole('landlord'), async (req, res) => {
  const { studentId, category, type, amount, dueDate } = req.body;

  // --- validation: ONE category, ONE type, ONE amount per bill ---
  if (!Object.hasOwn(BILL_TYPES, category)) return res.status(400).json({ error: 'Choose a category' });
  if (!BILL_TYPES[category].includes(type)) return res.status(400).json({ error: 'Choose an expense type' });
  if (!(Number(amount) > 0)) return res.status(400).json({ error: 'Amount must be greater than zero' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate || '')) return res.status(400).json({ error: 'Choose a due date' });

  // The student must belong to THIS landlord's dorm
  const student = await db
        .prepare("SELECT id, full_name, email FROM users WHERE id = ? AND role = 'student' AND landlord_id = ?")
    .get(studentId, req.user.id);
  if (!student) return res.status(400).json({ error: 'Select a student from your dorm' });

  // Category "Rent" is saved in the rent column, "Utilities Bill" in the utilities column
  const rent = category === 'Rent' ? Number(amount) : 0;
  const utilities = category === 'Utilities Bill' ? Number(amount) : 0;

  await db.prepare('INSERT INTO bills (landlord_id, student_id, rent, utilities, bill_type, due_date) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user.id, student.id, rent, utilities, type, dueDate);

  // EMAIL integration: tell the student about the new bill (no "await": the bill is already saved)
  const landlord = await db.prepare('SELECT full_name, dorm_name FROM users WHERE id = ?').get(req.user.id);
  const peso = Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  sendEmail(
    student.email,
    `New bill: ${type} (PHP ${peso})`,
    'You have a new bill',
    [
      `Hi <b>${esc(student.full_name)}</b>,`,
      `Your landlord <b>${esc(landlord.full_name)}</b> (${esc(landlord.dorm_name)}) added a new bill for you:`,
      `<b>Category:</b> ${esc(category)}<br><b>Type:</b> ${esc(type)}<br><b>Amount:</b> PHP ${peso}<br><b>Due date:</b> ${esc(dueDate)}`,
      'Please pay on time and check the My Bills page in DormLedger for the status.',
    ]
  );

  res.json({ ok: true });
});

router.patch('/:id/paid', requireRole('landlord'), async (req, res) => {
  const paid = req.body.paid ? 1 : 0;
  const paidAt = paid ? new Date().toISOString() : null;
  const result = await db
    .prepare('UPDATE bills SET paid = ?, paid_at = ? WHERE id = ? AND landlord_id = ?')
    .run(paid, paidAt, req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Bill not found' });

  // EMAIL integration: confirm the payment to the student (only when marked PAID, not when un-marked)
  if (paid) {
    const info = await db
      .prepare(`SELECT b.rent, b.utilities, b.bill_type, b.due_date, s.full_name, s.email,
                       l.full_name AS landlord_name, l.dorm_name
                FROM bills b
                JOIN users s ON s.id = b.student_id
                JOIN users l ON l.id = b.landlord_id
                WHERE b.id = ?`)
      .get(req.params.id);
    if (info) {
      const amount = Number(info.rent) + Number(info.utilities);
      const peso = amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      sendEmail(
        info.email,
        `Payment received: ${info.bill_type || 'Bill'} (PHP ${peso})`,
        'Your payment was confirmed',
        [
          `Hi <b>${esc(info.full_name)}</b>,`,
          `Your landlord <b>${esc(info.landlord_name)}</b> (${esc(info.dorm_name)}) marked this bill as <b>PAID</b>:`,
          `<b>Type:</b> ${esc(info.bill_type || 'Bill')}<br><b>Amount:</b> PHP ${peso}<br><b>Due date:</b> ${esc(info.due_date)}<br><b>Paid on:</b> ${esc(new Date(paidAt).toLocaleDateString('en-PH'))}`,
          'You can print your all-paid receipt from the My Bills page in DormLedger.',
        ]
      );
    }
  }

  res.json({ ok: true });
});

router.delete('/:id', requireRole('landlord'), async (req, res) => {
  const result = await db.prepare('DELETE FROM bills WHERE id = ? AND landlord_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Bill not found' });
  res.json({ ok: true });
});

module.exports = router;
