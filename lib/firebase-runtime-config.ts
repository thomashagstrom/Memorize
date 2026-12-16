// The app's Firebase settings, given to the page when it loads instead of when the app is built, so
// one build can run as the preview and as the live app. The server writes them from the
// FIREBASE_WEB_CONFIG setting (app/loomshift-config/firebase.js/route.ts); unset, there are none
// and the app uses the NEXT_PUBLIC_FIREBASE_* settings or the emulators, as before.
export interface RuntimeFirebaseConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  appId?: string;
  /** The sign-in tenant every user of this app belongs to. */
  tenantId?: string;
  /** The app's own Firestore database. */
  databaseId?: string;
}

export const RUNTIME_CONFIG_KEY = "__LOOMSHIFT_FIREBASE__";

const FIELDS = ['apiKey', 'authDomain', 'projectId', 'appId', 'tenantId', 'databaseId'] as const;

/** The settings the server wrote into this page; undefined on the server or when there are none. */
export function runtimeFirebaseConfig(): RuntimeFirebaseConfig | undefined {
  if (typeof window === 'undefined') return undefined;
  const value = (window as unknown as Record<string, unknown>)[RUNTIME_CONFIG_KEY];
  if (typeof value !== 'object' || value === null) return undefined;
  const config: RuntimeFirebaseConfig = {};
  for (const field of FIELDS) {
    const entry = (value as Record<string, unknown>)[field];
    if (typeof entry === 'string' && entry !== '') config[field] = entry;
  }
  return config;
}

/** The real project given at runtime, ready for initializeApp, or undefined when none was given. */
export function hostedFirebaseProject():
  | { apiKey: string; authDomain?: string; projectId: string; appId?: string }
  | undefined {
  const config = runtimeFirebaseConfig();
  if (!config?.projectId || !config.apiKey) return undefined;
  return {
    apiKey: config.apiKey,
    projectId: config.projectId,
    ...(config.authDomain ? { authDomain: config.authDomain } : {}),
    ...(config.appId ? { appId: config.appId } : {}),
  };
}
