import {
  connectAuthEmulator,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from "./assets/firebase/firebase-auth-BU4OMZEH.js";
import { database } from "./firebase-database-client.mjs?v=lazy-loading-v1-mobile-loading-v1";
import {
  connectFunctionsEmulator,
  getFunctions,
} from "./assets/firebase/firebase-functions-TFNFZUKR.js";
import * as client from "./firebase-client.js?v=app-check-v3-remove-royale-v1-retire-team-v1-ai-text-training-v1-roulette-training-v1-mobile-loading-v1";

export const useFirebaseEmulators = ["127.0.0.1", "localhost"].includes(location.hostname)
  && new URLSearchParams(location.search).has("firebaseEmulators");

// Keep a single bootstrap URL across releases. An already open landing
// page can have the previous client, which starts auto-refresh at init.
const { firebaseApp } = client;
client.enableGameAppCheck?.();

// Keep the same persistence search order as getAuth(), including existing users.
// Popup/redirect infrastructure is only needed when the user links Google.
export const auth = initializeAuth(firebaseApp, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
});
export { database };
export const functions = getFunctions(firebaseApp, "us-central1");

if (useFirebaseEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFunctionsEmulator(functions, "127.0.0.1", 5001);
}
