import { doc, runTransaction } from 'firebase/firestore';

import { nextBest } from '@/lib/bestScore';
import { getFirebase } from '@/lib/firebase';

/**
 * Saving a player's scores from the browser. There is no game server: `firestore.rules` limits
 * each player to their own entries, lets a best score only rise and lets a day's counted score be
 * written once. The rules cannot tell whether a score was really played.
 */

export type Player = { uid: string; displayName: string };

const dailyRef = (day: string, uid: string) => doc(getFirebase().db, 'dailyScores', `${day}_${uid}`);

/**
 * Records the player's attempt at `day`'s challenge. True when this is their first one, which is the
 * one that counts. The entry has no score yet, so it stays off the leaderboard.
 */
export async function claimDailyAttempt(player: Player, day: string): Promise<boolean> {
  const ref = dailyRef(day, player.uid);
  return runTransaction(getFirebase().db, async (tx) => {
    if ((await tx.get(ref)).exists()) return false;
    tx.set(ref, { day, uid: player.uid, displayName: player.displayName });
    return true;
  });
}

/**
 * Saves a finished game: the player's best if this is higher and, for their counted daily
 * attempt, the day's score. Resolves to the best.
 */
export async function saveResult(player: Player, score: number, countedDay?: string): Promise<number> {
  const profile = doc(getFirebase().db, 'profiles', player.uid);
  return runTransaction(getFirebase().db, async (tx) => {
    const stored = (await tx.get(profile)).data()?.bestScore as number | undefined;
    const best = nextBest(stored, score);
    tx.set(profile, { bestScore: best, displayName: player.displayName });
    if (countedDay) {
      tx.set(dailyRef(countedDay, player.uid), {
        day: countedDay,
        uid: player.uid,
        displayName: player.displayName,
        score,
      });
    }
    return best;
  });
}
