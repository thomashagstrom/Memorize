// Loads the app's Firebase settings before the app's own code runs (lib/firebase-runtime-config.ts).
// The settings come from a route read on every request, so the page itself stays static.
import Script from 'next/script';

export default function FirebaseRuntimeConfig() {
  return <Script src="/loomshift-config/firebase.js" strategy="beforeInteractive" />;
}
