'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret } = require('firebase-functions/params');
const { getFirestore } = require('firebase-admin/firestore');
const { createRoomService } = require('./service.mjs');
const { createSharedRoom, expireSharedRooms } = require('./shared.mjs');
const { openAITransport } = require('./openai.mjs');

const local = 'http://127.0.0.1:43731';
const site = 'https://hariaistadium.com';
const emulator = process.env.FUNCTIONS_EMULATOR === 'true';
const key = defineSecret('SHINO_OPENAI_API_KEY');
let offline;
let production;

function projectId() {
  const configured = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT;
  if (configured) return configured;
  try { return JSON.parse(process.env.FIREBASE_CONFIG || '{}').projectId; }
  catch { return null; }
}

function callable(turn) {
  return onCall({
    region: 'us-central1',
    cors: [emulator ? local : site],
    maxInstances: emulator ? 1 : 4,
    concurrency: 8,
    timeoutSeconds: 35,
    enforceAppCheck: !emulator,
    ...(turn && !emulator ? { secrets: [key] } : {}),
  }, async request => {
    const origin = request.rawRequest?.headers?.origin;
    const demo = process.env.FUNCTIONS_EMULATOR === 'true' && process.env.GCLOUD_PROJECT === 'demo-gazostadium';
    const live = !emulator && process.env.FUNCTIONS_EMULATOR !== 'true' && projectId() === 'gazostadium';
    if (!(demo && origin === local) && !(live && origin === site))
      throw new HttpsError('permission-denied', 'Invalid environment.');
    if (!request.auth?.uid || (live && !request.app?.appId))
      throw new HttpsError('unauthenticated', 'Verification required.');
    if ((turn && request.data?.action !== 'turn') || (!turn && !demo && request.data?.action === 'turn'))
      return { error: 'INPUT' };
    try {
      if (demo) {
        if (!offline) {
          offline = createRoomService();
          setInterval(offline.expire, 60_000).unref();
        }
        return await offline.handle(request.auth.uid, request.data);
      }
      production ??= createSharedRoom({ db: getFirestore(), transport: openAITransport(() => key.value()) });
      return await production.handle(request.auth.uid, request.data);
    } catch {
      // 例外の詳細や認証・会話データはログにも利用者にも返さない。
      return { error: 'SERVICE' };
    }
  });
}

exports.shinoRoom = callable(false);
exports.shinoRoomTurn = callable(true);
exports.cleanupShinoRooms = onSchedule({
  schedule: 'every 15 minutes', region: 'us-central1', maxInstances: 1, timeoutSeconds: 120,
}, async () => {
  if (emulator || projectId() !== 'gazostadium') return;
  try { await expireSharedRooms(getFirestore()); }
  catch { throw new Error('Room cleanup failed.'); }
});
