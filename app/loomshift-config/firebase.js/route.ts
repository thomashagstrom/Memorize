// The app's Firebase settings as a script, read from FIREBASE_WEB_CONFIG on every request
// (lib/firebase-runtime-config.ts). Unset, the script is empty and the app runs as it always has.
import { connection } from 'next/server';

import { RUNTIME_CONFIG_KEY } from '@/lib/firebase-runtime-config';
import { reportError } from '@/lib/friendly-errors';

export async function GET(): Promise<Response> {
  await connection();
  let body = '';
  const raw = process.env.FIREBASE_WEB_CONFIG;
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('FIREBASE_WEB_CONFIG is not a JSON object');
      }
      // Escaped so no value can close the script it is written into.
      const json = JSON.stringify(parsed).replace(/</g, '\\u003c');
      body = `window[${JSON.stringify(RUNTIME_CONFIG_KEY)}]=${json};`;
    } catch (e) {
      // The app then runs without it, on its build-time settings; the log says why.
      reportError('FIREBASE_WEB_CONFIG', e);
    }
  }
  return new Response(body, {
    headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' },
  });
}
