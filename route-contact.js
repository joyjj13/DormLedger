// ============================================================
// route-contact.js - landlord contact card
//
//   GET /api/contact   landlord: my card | student: my landlord's card
//   PUT /api/contact   (landlord) save my card
// ============================================================
const express = require('express');
const db = require('./db');
const { requireLogin, requireRole } = require('./middleware-auth');

const router = express.Router();
router.use(requireLogin);

router.get('/', (req, res) => {
  const landlordId = req.user.role === 'landlord' ? req.user.id : req.user.landlord_id;
  const card = db
    .prepare(`SELECT u.full_name AS landlord_name, u.dorm_name,
                     c.dorm_location, c.phone, c.gcash, c.facebook, c.office_location, c.consultation_hours
              FROM users u LEFT JOIN landlord_contacts c ON c.landlord_id = u.id
              WHERE u.id = ?`)
    .get(landlordId);
  res.json(card || {});
});

router.put('/', requireRole('landlord'), (req, res) => {
  const b = req.body;
  if (!b.dormName || !b.dormName.trim()) return res.status(400).json({ error: 'Dorm name is required' });
  if (b.facebook && !/^https?:\/\//i.test(b.facebook)) return res.status(400).json({ error: 'Facebook link must start with https://' });

  db.transaction(() => {
    db.prepare('UPDATE users SET dorm_name = ? WHERE id = ?').run(b.dormName.trim(), req.user.id);
    db.prepare(`INSERT INTO landlord_contacts (landlord_id, dorm_location, phone, gcash, facebook, office_location, consultation_hours)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (landlord_id) DO UPDATE SET
                  dorm_location = excluded.dorm_location, phone = excluded.phone, gcash = excluded.gcash,
                  facebook = excluded.facebook, office_location = excluded.office_location,
                  consultation_hours = excluded.consultation_hours`)
      .run(req.user.id, b.dormLocation || '', b.phone || '', b.gcash || '', b.facebook || '', b.officeLocation || '', b.consultationHours || '');
  })();
  res.json({ ok: true });
});

module.exports = router;
