/**
 * CLI helper: send a test notification to a userId via the sendNotification HTTP endpoint.
 * Usage: node send-notification.js [userId] ["Title"] ["Body"]
 * Default userId from common config. Requires backend server running and token in DB.
 *
 * Example: node send-notification.js 0b68ac36-17fb-49f4-bf21-04d10f5f6a75 "Test" "Hello"
 */
const userId = process.argv[2] || '0b68ac36-17fb-49f4-bf21-04d10f5f6a75';
const title = process.argv[3] || 'Safety Check';
const body = process.argv[4] || 'Test notification';

const baseUrl = process.env.SEND_NOTIFICATION_URL || 'http://localhost:7071';
const url = `${baseUrl.replace(/\/$/, '')}/areyousafetabhandler/sendNotification`;

async function main() {
  console.log('Sending notification to userId:', userId);
  console.log('Title:', title, '| Body:', body);
  console.log('POST', url);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, title, body }),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error('Failed:', res.status, text);
      process.exit(1);
    }
    console.log('Sent successfully:', text);
  } catch (e) {
    console.error('Error:', e.message);
    console.error('Make sure the backend is running: npm start');
    process.exit(1);
  }
}

main();
