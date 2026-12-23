import { colourCountForRound, flashMsForRound, isOrderLevel, patternForRound, pauseMsForRound, seededRandom, utcDay } from '@/lib/gridFlash';

/** Time the player is shown the pattern before they can answer. */
export const MIN_VIEW_MS = 1200;
/** Fastest a person can plausibly tap one cell. */
export const MIN_TAP_MS = 100;

/** A game as the server keeps it. The player only ever sees the current round's targets. */
export type Game = {
  uid: string;
  /** The round in play, starting at 1. */
  level: number;
  targets: number[];
  /** Colour of each target, parallel to `targets`; empty below the colour starting level. */
  colours: number[];
  /** In an order round, whether the targets must be tapped back in the opposite order to the flash. */
  reverse?: boolean;
  /** When the server issued the current round, in epoch milliseconds. */
  issuedAt: number;
  /** Rounds completed so far; this is the score. */
  score: number;
  over: boolean;
  /** Set when an impossible answer was rejected: the game never reaches the leaderboard. */
  voided: boolean;
  /** The UTC day (`YYYY-MM-DD`) of a daily challenge game; its patterns depend only on this day and the round. */
  day?: string;
  /** Whether this daily game is the player's one counted attempt of its day. */
  counted?: boolean;
};

export type Outcome =
  | { kind: 'continue'; game: Game }
  | { kind: 'over'; game: Game }
  | { kind: 'rejected'; game: Game };

/** The random function for a round: seeded by the day in a daily game, otherwise the caller's or Math.random. */
function randomFor(day: string | undefined, round: number, random?: () => number) {
  return day ? seededRandom(`${day}:${round}`) : random;
}

/** Starts a game. With `daily`, the patterns are the same for every player on that UTC day. */
export function newGame(
  uid: string,
  now: number,
  random?: () => number,
  daily?: { counted: boolean },
): Game {
  const day = daily ? utcDay(now) : undefined;
  return {
    uid,
    level: 1,
    ...patternForRound(1, randomFor(day, 1, random)),
    issuedAt: now,
    score: 0,
    over: false,
    voided: false,
    ...(daily ? { day, counted: daily.counted } : {}),
  };
}

const reject = (game: Game): Outcome => ({ kind: 'rejected', game: { ...game, over: true, voided: true } });

/**
 * Judges the taps a player made in `round`. The server alone decides the score:
 * a finished game, a round that was never issued, taps that came back faster than
 * a person could make them, or taps that do not add up are all rejected.
 */
export function submitAnswer(
  game: Game,
  round: number,
  taps: number[],
  now: number,
  random?: () => number,
  colours: number[] = [],
): Outcome {
  // A game that already ended is left exactly as it was, so a repeat changes nothing.
  if (game.over) return { kind: 'rejected', game };
  if (round !== game.level) return reject(game);
  if (taps.length === 0 || !taps.every((t) => Number.isInteger(t))) return reject(game);
  if (now - game.issuedAt < MIN_VIEW_MS + MIN_TAP_MS * taps.length) return reject(game);
  // At a pause level the answer may only come once the flash and then the pause have ended.
  const pauseMs = pauseMsForRound(game.level);
  if (pauseMs > 0 && now - game.issuedAt < flashMsForRound(game.level, game.targets.length) + pauseMs) {
    return reject(game);
  }

  // In a colour round every tap names one of that level's colours; a round claiming a different colour count is rejected.
  const coloured = (game.colours ?? []).length > 0;
  const colourCount = colourCountForRound(game.level);
  const validColours =
    colours.length === taps.length && colours.every((c) => Number.isInteger(c) && c >= 0 && c < colourCount);
  if (coloured && !validColours) return reject(game);

  // In an order round the taps must come in the order the cells flashed, or back to front in a reverse round.
  const ordered = isOrderLevel(game.level);
  const reverse = game.reverse ?? false;
  const seen: number[] = [];
  for (const [i, cell] of taps.entries()) {
    const at = game.targets.indexOf(cell);
    const expected = reverse ? game.targets[game.targets.length - 1 - i] : game.targets[i];
    if (at < 0 || seen.includes(cell) || (ordered && expected !== cell) || (coloured && game.colours[at] !== colours[i])) {
      // A wrong tap is the player's last one.
      if (i !== taps.length - 1) return reject(game);
      return { kind: 'over', game: { ...game, over: true } };
    }
    seen.push(cell);
  }
  // Right so far but not every lit cell was tapped: no round ended this way.
  if (seen.length !== game.targets.length) return reject(game);

  const level = game.level + 1;
  const next: Game = {
    ...game,
    level,
    score: game.score + 1,
    ...patternForRound(level, randomFor(game.day, level, random)),
    issuedAt: now,
  };
  return { kind: 'continue', game: next };
}
