// ============================================================
// route-auth.js - sign up, log in, and "who am I"
// REQUIREMENT: Express.js REST API (authentication)
//
//   GET  /api/auth/dorms    list of dorms (for the sign-up dropdown)
//   POST /api/auth/signup   create a student or landlord account
//   POST /api/auth/login    log in and receive a token
//   GET  /api/auth/me       get the logged-in user's details
// ============================================================
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../data/db');
const { makeToken, requireLogin, asyncRouter } = require('./middleware-auth');

const router = asyncRouter();

// Remove the password hash before sending a user to the browser
function publicUser(u) {
  return {
    id: u.id,
    role: u.role,
    full_name: u.full_name,
    email: u.email,
    dorm_name: u.dorm_name,
    landlord_id: u.landlord_id,
    room_number: u.room_number,
    monthly_allowance: u.monthly_allowance,
  };
}

// List all dorms so a new student can choose theirs
router.get('/dorms', async (req, res) => {
  const dorms = await db
    .prepare(`SELECT id, dorm_name, full_name AS landlord_name
          FROM users WHERE role = 'landlord' AND email NOT LIKE '%@demo.com'
          ORDER BY dorm_name`)
    .all();
  res.json(dorms);
});

// Create an account
router.post('/signup', async (req, res) => {
  const { role, fullName, email, password, dormName, landlordId, room } = req.body;

  // --- validation (check the input before saving) ---
  if (role !== 'student' && role !== 'landlord') return res.status(400).json({ error: 'Choose a role' });
  if (!fullName || !fullName.trim()) return res.status(400).json({ error: 'Please enter your full name' });
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email' });
  if (!password || password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });

  const cleanEmail = email.trim().toLowerCase();
  if (await db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail)) {
    return res.status(400).json({ error: 'An account with this email already exists. Please sign in.' });
  }

  // Hash the password (one-way scramble) before saving it
  const hash = bcrypt.hashSync(password, 10);
  let userId;

  if (role === 'landlord') {
    if (!dormName || !dormName.trim()) return res.status(400).json({ error: 'Please enter your dorm name' });
    const result = await db
      .prepare(`INSERT INTO users (role, full_name, email, password_hash, dorm_name)
                VALUES ('landlord', ?, ?, ?, ?)`)
      .run(fullName.trim(), cleanEmail, hash, dormName.trim());
    userId = result.lastInsertRowid;
    // every landlord gets an empty contact card they can fill in later
    await db.prepare('INSERT INTO landlord_contacts (landlord_id) VALUES (?)').run(userId);
  } else {
    if (!landlordId) return res.status(400).json({ error: 'Please select your dorm' });
    if (!room || !room.trim()) return res.status(400).json({ error: 'Please enter your room number' });
    const landlord = await db.prepare("SELECT id FROM users WHERE id = ? AND role = 'landlord'").get(landlordId);
    if (!landlord) return res.status(400).json({ error: 'That dorm does not exist' });
    const result = await db
      .prepare(`INSERT INTO users (role, full_name, email, password_hash, landlord_id, room_number)
                VALUES ('student', ?, ?, ?, ?, ?)`)
      .run(fullName.trim(), cleanEmail, hash, landlord.id, room.trim());
    userId = result.lastInsertRowid;
  }

  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.json({ token: makeToken(user.id), user: publicUser(user) });
});

// Log in
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').trim().toLowerCase());

  // Same message for "no such email" and "wrong password" (safer)
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  res.json({ token: makeToken(user.id), user: publicUser(user) });
});

// Who is logged in right now?
router.get('/me', requireLogin, async (req, res) => {
  res.json(publicUser(req.user));
});

module.exports = router;
