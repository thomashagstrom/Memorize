import { colourCountForRound, isOrderLevel, pauseMsForRound, type Pattern } from '@/lib/gridFlash';
import { newGame, submitAnswer, type Game } from '@/lib/gameSession';
import { claimDailyAttempt, saveResult, type Player } from '@/lib/scoreStore';

/** A failed game step, carrying the plain sentence to show the player. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'RequestError';
  }
}

export const SESSION_EXPIRED = 'Your session has expired, please sign in again.';
export const START_FAILED = 'We could not start the game. Check your connection and try again.';

/** Firebase codes that mean the stored sign-in can no longer be renewed. */
const SESSION_ENDED_CODES = new Set([
  'auth/invalid-refresh-token',
  'auth/user-token-expired',
  'auth/user-disabled',
  'auth/user-not-found',
]);

/** A signed-in player's game: it issues each round, scores the answers and saves the result. */
export type SavedGame = {
  /** Starts a game and resolves to the first round's pattern. */
  start(): Promise<Pattern>;
  /** Scores the taps (and their colours, in a colour round) of the current round. Rejects when they do not add up. */
  answer(
    taps: number[],
    colours?: number[],
  ): Promise<({ kind: 'continue' } & Pattern) | { kind: 'over'; best: number }>;
};

const patternOf = (game: Game): Pattern => ({
  targets: game.targets,
  colours: game.colours,
  colourCount: colourCountForRound(game.level),
  ordered: isOrderLevel(game.level),
  reverse: game.reverse ?? false,
  pauseMs: pauseMsForRound(game.level),
});

const codeOf = (e: unknown) => (e as { code?: string } | null)?.code;

export function createSavedGame(
  player: Player,
  renewSignIn: () => Promise<unknown>,
  daily = false,
): SavedGame {
  let game: Game | undefined;

  return {
    async start() {
      try {
        // A sign-in that can no longer be renewed is an expired session, not a lost connection.
        await renewSignIn();
        const now = Date.now();
        const fresh = newGame(player.uid, now, undefined, daily ? { counted: false } : undefined);
        if (fresh.day) fresh.counted = await claimDailyAttempt(player, fresh.day);
        game = fresh;
        return patternOf(fresh);
      } catch (e) {
        const code = codeOf(e);
        console.error('[game:start]', code ?? 'no-code', e);
        if (code && SESSION_ENDED_CODES.has(code)) throw new RequestError(SESSION_EXPIRED, 401);
        throw new RequestError(START_FAILED);
      }
    },
    async answer(taps, colours) {
      if (!game) throw new Error('No game has been started.');
      const outcome = submitAnswer(game, game.level, taps, Date.now(), undefined, colours);
      if (outcome.kind === 'rejected') {
        game = outcome.game;
        throw new Error('Those taps do not add up.');
      }
      if (outcome.kind === 'continue') {
        game = outcome.game;
        return { kind: 'continue', ...patternOf(game) };
      }
      const best = await saveResult(
        player,
        outcome.game.score,
        outcome.game.counted ? outcome.game.day : undefined,
      );
      game = outcome.game;
      return { kind: 'over', best };
    },
  };
}
