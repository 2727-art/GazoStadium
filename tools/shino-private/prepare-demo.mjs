// Supply the same prerequisite as anju-pay-functions-integration-emulator.test.js.
// Fixed loopback URLs and a create-only request. Never use application credentials.
const hub = await fetch('http://127.0.0.1:4400/emulators', { redirect: 'error' });
const list = await hub.json();
for (const [name, port] of Object.entries({ firestore: 8080, auth: 9099, functions: 5001, database: 9000 })) {
  if (list[name]?.host !== '127.0.0.1' || list[name]?.port !== port) throw Error('Missing local emulator: ' + name);
}
const base = 'http://127.0.0.1:8080/v1/projects/demo-gazostadium/databases/(default)/documents/systemConfig';
const options = { redirect: 'error', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' } };
const response = await fetch(base + '?documentId=anjuPayLedger', {
  ...options, method: 'POST',
  body: JSON.stringify({ fields: {
    enabled: { booleanValue: true },
    activatedAt: { timestampValue: new Date(Date.now() - 60_000).toISOString() },
  } }),
});
if (!response.ok && response.status !== 409) throw Error('Demo fixture failed: ' + response.status);
const doc = await (await fetch(base + '/anjuPayLedger', options)).json();
if (!doc.fields?.enabled.booleanValue || !doc.fields?.activatedAt.timestampValue) {
  throw Error('Different ledger fixture found in demo-gazostadium. Existing data left unchanged.');
}
console.log('Local demo game prerequisites ready.');
