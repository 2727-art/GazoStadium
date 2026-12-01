import {
  connectFirestoreEmulator,
  getFirestore,
} from "./assets/firebase/firebase-firestore-QNR56A4P.js";
import { firebaseApp } from "./firebase-client.js?v=app-check-v3-remove-royale-v1-retire-team-v1-ai-text-training-v1-roulette-training-v1-mobile-loading-v1";
import { useFirebaseEmulators } from "./firebase-session-services.mjs?v=quest-facilities-v1";
export { auth, database, functions, useFirebaseEmulators } from "./firebase-session-services.mjs?v=quest-facilities-v1";

const isLocalhost = ["127.0.0.1", "localhost"].includes(location.hostname);
const searchParams = new URLSearchParams(location.search);
export const useOfflineMarketPreview = isLocalhost
  && (searchParams.has("marketPreview")
    || searchParams.has("aiTextTrainingPreview")
    || searchParams.has("rouletteTrainingPreview"))
  && !useFirebaseEmulators;

export const firestore = getFirestore(firebaseApp);
if (useFirebaseEmulators) {
  connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
}
