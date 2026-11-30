// ============================================================
// route-feedback.js - feedback wall with 6 categories and anonymous option
//
//   GET  /api/feedback   landlord: my dorm's feedback | student: my dorm's feedback
//   POST /api/feedback   (student) submit feedback
// ============================================================
const express = require('express');
const db = require('../data/db');
const { requireLogin, requireRole, asyncRouter } = require('./middleware-auth');
const { FEEDBACK_CATEGORIES } = require('./constants');

const router = asyncRouter();
router.use(requireLogin);

router.get('/', async (req, res) => {
  const landlordId = req.user.role === 'landlord' ? req.user.id : req.user.landlord_id;
  const rows = await db
    .prepare(`SELECT f.id, f.rating, f.category, f.message, f.anonymous, f.created_at, f.student_id,
                     u.full_name, u.room_number
              FROM feedback f JOIN users u ON u.id = f.student_id
              WHERE f.landlord_id = ? ORDER BY f.id DESC`)
    .all(landlordId);

  // Hide the name and room when the student chose "post anonymously"
  const wall = rows.map((f) => ({
    id: f.id,
    rating: f.rating,
    category: f.category,
    message: f.message,
    created_at: f.created_at,
    anonymous: !!f.anonymous,
    author_name: f.anonymous ? null : f.full_name,
    room_number: f.anonymous ? null : f.room_number,
    is_mine: f.student_id === req.user.id,
  }));
  res.json(wall);
});

router.post('/', requireRole('student'), async (req, res) => {
  const { rating, category, message, anonymous } = req.body;
  if (!req.user.landlord_id) return res.status(400).json({ error: "You're not linked to a dorm" });
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Choose a rating from 1 to 5' });
  if (!FEEDBACK_CATEGORIES.includes(category)) return res.status(400).json({ error: 'Choose a valid category' });
  if (!message || !message.trim()) return res.status(400).json({ error: 'Write a short message' });

  await db.prepare('INSERT INTO feedback (landlord_id, student_id, rating, category, message, anonymous) VALUES (?, ?, ?, ?, ?, ?)')
    .run(req.user.landlord_id, req.user.id, Math.round(rating), category, message.trim(), anonymous ? 1 : 0);
  res.json({ ok: true });
});

module.exports = router;
