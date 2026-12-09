import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, setLogLevel } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

// Suprime warnings internos de conexão dociata do Firestore
setLogLevel('silent');

interface FirebaseAppConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

const typedConfig = firebaseConfig as FirebaseAppConfig;

// Strict Project ID & Production Database Enforcement
const EXPECTED_PROJECT_ID = "gen-lang-client-0000764233";
const PRODUCTION_DATABASE_ID = "(default)";
if (typedConfig.projectId !== EXPECTED_PROJECT_ID) {
  throw new Error(`CRITICAL: Firebase Project ID Mismatch. Found: ${typedConfig.projectId}, Expected: ${EXPECTED_PROJECT_ID}`);
}

const rawDbId = typedConfig.firestoreDatabaseId;
if (rawDbId && rawDbId !== PRODUCTION_DATABASE_ID) {
  console.warn(
    `⚠️ [Firestore Client] Ignoring non-production databaseId "${rawDbId}" and enforcing "${PRODUCTION_DATABASE_ID}" for project ${EXPECTED_PROJECT_ID}.`
  );
}

// Initialize Firebase
console.log("🔥 [Firebase Client] Initializing with Project:", typedConfig.projectId);
export const app = initializeApp(typedConfig);

// Always bind to the production (default) Firestore database for Discreta Boutique
export const db = initializeFirestore(app, { experimentalForceLongPolling: true });

export const auth = getAuth(app);
export const storage = getStorage(app, typedConfig.storageBucket);

console.log("📍 [Firebase Client] App Project ID:", app.options.projectId);
console.log("📦 [Firestore Client] Initialized Database:", PRODUCTION_DATABASE_ID);


