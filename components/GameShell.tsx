'use client';

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { useEffect, useMemo, useState } from 'react';

import Link from 'next/link';

import { loadBest } from '@/lib/bestScore';
import { getFirebase } from '@/lib/firebase';
import { createSavedGame, type SavedGame } from '@/lib/gameClient';

import GridFlash from './GridFlash';

/** Header with Google sign-in and the profile, around a game that saves the best score for signed-in players. */
export default function GameShell() {
  // undefined = still finding out, null = signed out.
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [best, setBest] = useState<{ uid: string; value: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [daily, setDaily] = useState(false);

  useEffect(() => onAuthStateChanged(getFirebase().auth, setUser), []);

  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    let current = true;
    loadBest(uid).then(
      (value) => current && setBest({ uid, value }),
      () => current && setError('Could not load your best score.'),
    );
    return () => {
      current = false;
    };
  }, [uid]);

  async function signIn() {
    setError(null);
    try {
      await signInWithPopup(getFirebase().auth, new GoogleAuthProvider());
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setError('Sign in failed. Please try again.');
      }
    }
  }

  // A signed-in player's game is scored and saved. Guests play and nothing is saved.
  const remote = useMemo<SavedGame | undefined>(() => {
    if (!user) return undefined;
    const player = { uid: user.uid, displayName: user.displayName ?? user.email ?? 'Player' };
    const game = createSavedGame(player, () => user.getIdToken(), daily);
    return {
      async start() {
        setError(null);
        try {
          const pattern = await game.start();
          setError(null);
          return pattern;
        } catch (e) {
          console.error('Could not start the game:', (e as { status?: number }).status ?? 'no response');
          // A 401 means the sign-in is no longer good: sign out so the player can sign in again.
          if ((e as { status?: number }).status === 401) void signOut(getFirebase().auth);
          setError(
            e instanceof Error && e.name === 'RequestError'
              ? e.message
              : 'Could not start the game. Please try again.',
          );
          throw e;
        }
      },
      async answer(taps, colours) {
        try {
          const result = await (colours ? game.answer(taps, colours) : game.answer(taps));
          if (result.kind === 'over') setBest({ uid: user.uid, value: result.best });
          return result;
        } catch (e) {
          if ((e as { status?: number }).status === 401) {
            void signOut(getFirebase().auth);
            setError(e instanceof Error ? e.message : 'Your session has expired, please sign in again.');
            throw e;
          }
          setError('Could not save your score.');
          throw e;
        }
      },
    };
  }, [user, daily]);

  return (
    <>
      <header className="flex flex-wrap items-center justify-end gap-3 p-2">
        <Link href="/leaderboard" className="rounded border px-3 py-1">
          Leaderboard
        </Link>
        {user === undefined ? null : user === null ? (
          <button
            className="rounded border px-3 py-1"
            onClick={() => void signIn()}
          >
            Sign in with Google
          </button>
        ) : (
          <section aria-label="Profile" className="flex flex-wrap items-center gap-3">
            <span>{user.displayName ?? user.email ?? 'Player'}</span>
            <span>
              Best score: <strong data-testid="best-score">{best && best.uid === uid ? best.value : '…'}</strong>
            </span>
            <button
              className="rounded border px-3 py-1"
              onClick={() => void signOut(getFirebase().auth)}
            >
              Sign out
            </button>
          </section>
        )}
      </header>
      {error ? <p role="alert" className="text-center">{error}</p> : null}
      {user ? (
        <div className="flex flex-wrap justify-center gap-2">
          {[false, true].map((d) => (
            <button
              key={String(d)}
              aria-pressed={daily === d}
              className={`rounded border px-3 py-1 ${daily === d ? 'bg-blue-700 text-white' : ''}`}
              onClick={() => setDaily(d)}
            >
              {d ? 'Daily challenge' : 'Free play'}
            </button>
          ))}
        </div>
      ) : null}
      <GridFlash key={String(daily)} remote={remote} />
    </>
  );
}
