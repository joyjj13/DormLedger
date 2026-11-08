// ============================================================
// db.js - connects to the SQLite database and creates the tables
// Every route file imports this file to read/write data.
//
// We use "node:sqlite", the SQLite that is BUILT INTO Node.js (version 22.13 or newer).
// That means: no extra database package, no Python, no Visual Studio needed.
// ============================================================
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

// The database is just one file. You can change its location with DB_PATH.
const dbFile = process.env.DB_PATH || path.join(__dirname, 'dormledge.db');
const db = new DatabaseSync(dbFile);

db.exec('PRAGMA foreign_keys = ON'); // makes "ON DELETE CASCADE" work

// Create the tables (from schema.sql) if they do not exist yet
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// Small helper: run several changes together. If one fails, NOTHING is saved.
// Usage:  db.transaction(() => { ... })()
db.transaction = (work) => () => {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
};

module.exports = db;
