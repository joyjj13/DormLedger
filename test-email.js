require('./data/db');   // loads the .env file
const { sendEmail } = require('./business/mailer');
const to = process.argv[2];
if (!to) { console.log('Usage: node test-email.js you@example.com'); process.exit(1); }
sendEmail(to, 'DormLedger test email', 'It works!', ['If you can read this, the email integration is working.']).then(() => process.exit(0));