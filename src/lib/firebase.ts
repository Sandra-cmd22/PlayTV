import { initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAnalytics, type Analytics, isSupported } from 'firebase/analytics';

function readFirebaseOptions(): FirebaseOptions | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (!apiKey || !projectId) return null;

  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const storageBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim();
  const messagingSenderId = import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim();
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();
  const measurementId = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim();

  return {
    apiKey,
    projectId,
    ...(authDomain ? { authDomain } : {}),
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
    ...(appId ? { appId } : {}),
    ...(measurementId ? { measurementId } : {}),
  };
}

let app: FirebaseApp | null = null;
let analytics: Analytics | null = null;

/** Inicializa Firebase quando as variáveis VITE_FIREBASE_* estão definidas. */
export function initFirebase(): FirebaseApp | null {
  if (app) return app;
  const options = readFirebaseOptions();
  if (!options) return null;
  app = initializeApp(options);
  return app;
}

export function getFirebaseApp(): FirebaseApp | null {
  return app;
}

/** Analytics só em produção web (não Tizen); ignora falhas silenciosamente. */
export async function initFirebaseAnalytics(): Promise<Analytics | null> {
  if (analytics) return analytics;
  const firebaseApp = initFirebase();
  if (!firebaseApp) return null;
  if (import.meta.env.DEV) return null;
  if (import.meta.env.VITE_PLATFORM === 'tizen') return null;
  if (typeof window === 'undefined') return null;

  try {
    const supported = await isSupported();
    if (!supported) return null;
    analytics = getAnalytics(firebaseApp);
    return analytics;
  } catch {
    return null;
  }
}