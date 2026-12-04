const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');   // project folder (the .env file stays here)
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));

const { createClient } = require('@libsql/client');
const client = createClient({
  url: process.env.TURSO_DATABASE_URL || 'file:dormledge.db',  // walang .env = local file pa rin
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const db = {
  prepare(sql) {
    return {
      all: async (...args) => (await client.execute({ sql, args })).rows.map((r) => ({ ...r })),
      get: async (...args) => (await client.execute({ sql, args })).rows.map((r) => ({ ...r }))[0],
      run: async (...args) => {
        const r = await client.execute({ sql, args });
        return { changes: r.rowsAffected, lastInsertRowid: Number(r.lastInsertRowid) };
      },
    };
  },
  // maraming pagbabago nang sabay: lahat ma-save, o wala
  batch: (list) => client.batch(list.map(([sql, args = []]) => ({ sql, args })), 'write'),
};

db.ready = (async () => {
  await client.executeMultiple(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

  const columns = (await client.execute('PRAGMA table_info(bills)')).rows.map((r) => r.name);
    if (!columns.includes('bill_type')) {
    await client.execute('ALTER TABLE bills ADD COLUMN bill_type TEXT');
  }
  // when the student pressed "I've paid" (NULL = not yet)
  if (!columns.includes('student_notified_at')) {
    await client.execute('ALTER TABLE bills ADD COLUMN student_notified_at TEXT');
  }
})();
module.exports = db;