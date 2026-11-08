// ============================================================
// middleware-auth.js
// REQUIREMENT: Back-end security - login check and role check
//
// A "middleware" is a function that runs BEFORE a route.
// If something is wrong it stops the request with an error.
// ============================================================
const jwt = require('jsonwebtoken');
const db = require('./db');

// Secret key used to sign login tokens. Set JWT_SECRET when you deploy online.
const JWT_SECRET = process.env.JWT_SECRET || 'dormledge-dev-secret-change-me';

// Create a login token that is valid for 7 days
function makeToken(userId) {
  return jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: '7d' });
}

// 1) requireLogin: the browser must send "Authorization: Bearer <token>"
function requireLogin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Please log in first' });

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    // Look the user up again so a deleted account cannot keep using an old token
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.id);
    if (!user) return res.status(401).json({ error: 'Account no longer exists' });
    req.user = user; // route files can now use req.user
    next();
  } catch (err) {
    res.status(401).json({ error: 'Session expired, please log in again' });
  }
}

// 2) requireRole('landlord') or requireRole('student'): blocks the wrong role
function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) {
      return res.status(403).json({ error: `Only a ${role} can do this` });
    }
    next();
  };
}

module.exports = { makeToken, requireLogin, requireRole };
