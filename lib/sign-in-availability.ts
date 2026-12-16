// Whether sign-in can work on this page. With no real Firebase project configured the app points
// sign-in at the emulators on 127.0.0.1, which answer on a developer's own machine and in LoomShift's
// own checks (they mark their pages), and nowhere else: in a visitor's browser that address is their
// own computer, where nothing listens.
import { hostedFirebaseProject } from './firebase-runtime-config';

export function signInAvailable(): boolean {
  // Read as a literal so Next.js inlines it, as in lib/firebase.ts.
  if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) return true;
  // A project given to the page at runtime, as LoomShift hosting does, is just as real.
  if (hostedFirebaseProject()) return true;
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') return true;
  return (window as unknown as Record<string, unknown>)["__loomshiftEmulators"] === true;
}
