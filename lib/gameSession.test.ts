import { describe, expect, it } from 'vitest';

import {
  COLOUR_START_LEVEL,
  COLOURS,
  ORDER_START_LEVEL,
  colourCountForRound,
  flashMsForRound,
  gridSizeForRound,
  pauseMsForRound,
  patternForRound,
  seededRandom,
  utcDay,
} from './gridFlash';
import { MIN_TAP_MS, MIN_VIEW_MS, newGame, submitAnswer } from './gameSession';

const T0 = 1_000_000;
const slow = (taps: number) => T0 + MIN_VIEW_MS + MIN_TAP_MS * taps + 1;

describe('server-issued rounds', () => {
  it('generates each round on the server and only issues the next one after the current is answered', () => {
    const game = newGame('u1', T0);
    expect(game.level).toBe(1);
    expect(game.targets).toHaveLength(2);

    const outcome = submitAnswer(game, 1, [...game.targets], slow(2));
    expect(outcome.kind).toBe('continue');
    expect(outcome.game.level).toBe(2);
    expect(outcome.game.targets).toHaveLength(3);
  });
});

describe('colour levels', () => {
  /** A game at `level`, as if the earlier rounds were won. */
  const at = (level: number) => ({ ...newGame('u1', T0), ...patternForRound(level), level });

  it('keeps patterns single-colour below the colour starting level', () => {
    const game = at(COLOUR_START_LEVEL - 1);
    expect(game.colours).toEqual([]);
    const outcome = submitAnswer(game, game.level, [...game.targets], slow(game.targets.length));
    expect(outcome.kind).toBe('continue');
  });

  it('gives each lit square a colour from the colour starting level onwards', () => {
    const game = at(COLOUR_START_LEVEL);
    expect(game.colours).toHaveLength(game.targets.length);
    expect(game.colours.every((c) => c >= 0 && c < COLOURS.length)).toBe(true);
  });

  it('marks a right-position, wrong-colour answer wrong', () => {
    const game = at(COLOUR_START_LEVEL);
    const colours = [...game.colours];
    const colourCount = colourCountForRound(game.level);
    colours[colours.length - 1] = (colours[colours.length - 1] + 1) % colourCount;
    const outcome = submitAnswer(game, game.level, [...game.targets], slow(game.targets.length), undefined, colours);
    expect(outcome.kind).toBe('over');
    expect(outcome.game.score).toBe(game.score);
  });

  it('continues when position and colour both match', () => {
    const game = at(COLOUR_START_LEVEL);
    const outcome = submitAnswer(game, game.level, [...game.targets], slow(game.targets.length), undefined, [
      ...game.colours,
    ]);
    expect(outcome.kind).toBe('continue');
    expect(outcome.game.score).toBe(1);
  });

  it('rejects an answer that sends no colours in a colour round', () => {
    const game = at(COLOUR_START_LEVEL);
    const outcome = submitAnswer(game, game.level, [...game.targets], slow(game.targets.length));
    expect(outcome.kind).toBe('rejected');
  });

  it('uses 2 colours at the colour starting level, growing with level up to a fixed maximum', () => {
    expect(colourCountForRound(COLOUR_START_LEVEL)).toBe(2);
    expect(colourCountForRound(COLOUR_START_LEVEL + 1)).toBe(3);
    expect(colourCountForRound(COLOUR_START_LEVEL + 100)).toBe(COLOURS.length);
  });

  it('rejects a round whose colours claim a count the server did not issue for that level', () => {
    const game = at(COLOUR_START_LEVEL);
    const colourCount = colourCountForRound(game.level);
    expect(colourCount).toBeLessThan(COLOURS.length);
    // A colour index within COLOURS but outside this level's colour count is rejected.
    const colours = [...game.colours];
    colours[colours.length - 1] = colourCount;
    const outcome = submitAnswer(game, game.level, [...game.targets], slow(game.targets.length), undefined, colours);
    expect(outcome.kind).toBe('rejected');
  });

  it('gives two daily players identical coloured patterns for the same level', () => {
    const day = Date.UTC(2026, 0, 5, 3);
    let a = newGame('u1', day, undefined, { counted: true });
    let b = newGame('u2', day + 3_600_000, undefined, { counted: true });
    for (let round = 1; round < COLOUR_START_LEVEL; round++) {
      const now = day + 7_200_000 + round * 100_000;
      a = submitAnswer(a, round, [...a.targets], now, undefined, [...a.colours]).game;
      b = submitAnswer(b, round, [...b.targets], now, undefined, [...b.colours]).game;
    }
    expect(a.level).toBe(COLOUR_START_LEVEL);
    expect(a.colours.length).toBeGreaterThan(0);
    expect(b.targets).toEqual(a.targets);
    expect(b.colours).toEqual(a.colours);
  });
});

describe('order levels', () => {
  const orderGame = () => ({
    ...newGame('u1', T0),
    level: ORDER_START_LEVEL,
    ...patternForRound(ORDER_START_LEVEL, seededRandom('order')),
  });

  it('flashes cells one at a time from the first order level onward, not before', () => {
    expect(patternForRound(ORDER_START_LEVEL - 1, seededRandom('a')).ordered).toBe(false);
    expect(patternForRound(ORDER_START_LEVEL, seededRandom('a')).ordered).toBe(true);
  });

  it('accepts the taps in the flash order', () => {
    const game = orderGame();
    const out = submitAnswer(game, game.level, [...game.targets], slow(game.targets.length), undefined, [...game.colours]);
    expect(out.kind).toBe('continue');
  });

  it('marks a round failed when every cell and colour is right but tapped in the wrong order', () => {
    const game = orderGame();
    // The player taps a lit cell, in its own colour, before its turn; the round ends on that tap.
    const out = submitAnswer(game, game.level, [game.targets[1]], slow(1), undefined, [game.colours[1]]);
    expect(out.kind).toBe('over');
    expect(out.game.score).toBe(0);
  });

  it('gives the same flash order for the same daily round', () => {
    const day = Date.UTC(2026, 0, 5, 3);
    const roundOf = (now: number) => ({
      ...newGame('u', now, undefined, { counted: true }),
      ...patternForRound(ORDER_START_LEVEL, seededRandom(`${utcDay(now)}:${ORDER_START_LEVEL}`)),
    });
    expect(roundOf(day).targets).toEqual(roundOf(day + 3_600_000).targets);
  });

  it('does not require order below the first order level', () => {
    const game = { ...newGame('u1', T0), ...patternForRound(3, seededRandom('x')), level: 3 };
    const out = submitAnswer(game, 3, [...game.targets].reverse(), slow(game.targets.length));
    expect(out.kind).toBe('continue');
  });

  it('accepts the taps in reverse order in a reverse round', () => {
    const game = {
      ...newGame('u1', T0),
      level: ORDER_START_LEVEL,
      ...patternForRound(ORDER_START_LEVEL, seededRandom('b')),
    };
    expect(game.reverse).toBe(true);
    const out = submitAnswer(
      game,
      game.level,
      [...game.targets].reverse(),
      slow(game.targets.length),
      undefined,
      [...game.colours].reverse(),
    );
    expect(out.kind).toBe('continue');
  });

  it('rejects the flash order itself in a reverse round', () => {
    const game = {
      ...newGame('u1', T0),
      level: ORDER_START_LEVEL,
      ...patternForRound(ORDER_START_LEVEL, seededRandom('b')),
    };
    expect(game.reverse).toBe(true);
    // The player taps the flash's first cell, which is right in a forward round but is this round's last cell to tap.
    const out = submitAnswer(game, game.level, [game.targets[0]], slow(1), undefined, [game.colours[0]]);
    expect(out.kind).toBe('over');
    expect(out.game.score).toBe(0);
  });

  it('gives the same reverse flag to every daily player for the same round', () => {
    const day = Date.UTC(2026, 0, 5, 3);
    const roundOf = (now: number) => ({
      ...newGame('u', now, undefined, { counted: true }),
      ...patternForRound(ORDER_START_LEVEL, seededRandom(`${utcDay(now)}:${ORDER_START_LEVEL}`)),
    });
    expect(roundOf(day).reverse).toBe(roundOf(day + 3_600_000).reverse);
  });
});

describe('daily challenge patterns', () => {
  const DAY1 = Date.UTC(2026, 0, 5, 3);
  const play = (uid: string, start: number) => {
    let game = newGame(uid, start, undefined, { counted: true });
    const seen = [[game.targets, game.colours]];
    let now = start;
    for (let round = 1; round <= 6; round++) {
      now += MIN_VIEW_MS + MIN_TAP_MS * game.targets.length + 1;
      game = submitAnswer(game, round, [...game.targets], now, undefined, [...game.colours]).game;
      seen.push([game.targets, game.colours]);
    }
    return seen;
  };

  it('gives every player the same sequence of patterns on a given UTC day', () => {
    expect(play('u1', DAY1)).toEqual(play('u2', DAY1 + 20 * 3_600_000));
  });

  it('gives a different sequence on the next UTC day', () => {
    expect(play('u1', DAY1)).not.toEqual(play('u1', DAY1 + 24 * 3_600_000));
  });
});

describe('endless rounds', () => {
  it('keeps a correct player going past round 10 on a grid that fits every lit cell', () => {
    let game = newGame('u1', T0);
    let now = T0;
    for (let round = 1; round <= 15; round++) {
      const previous = game.targets;
      const previousColours = game.colours;
      now += Math.max(MIN_VIEW_MS, flashMsForRound(round, previous.length) + pauseMsForRound(round)) + MIN_TAP_MS * previous.length + 1;
      const taps = game.reverse ? [...previous].reverse() : [...previous];
      const colours = game.reverse ? [...previousColours].reverse() : [...previousColours];
      const outcome = submitAnswer(game, round, taps, now, undefined, colours);
      expect(outcome.kind).toBe('continue');
      game = outcome.game;
      expect(game.targets).not.toEqual(previous);
      expect(game.targets.length).toBeLessThan(gridSizeForRound(game.level) ** 2);
      expect(Math.max(...game.targets)).toBeLessThan(gridSizeForRound(game.level) ** 2);
    }
    expect(game.level).toBe(16);
    expect(game.score).toBe(15);
  });
});

describe('server-computed score', () => {
  it('scores the rounds the submitted answers completed, whatever the browser might claim', () => {
    let game = newGame('u1', T0);
    let now = T0;
    for (let round = 1; round <= 3; round++) {
      now = slow(game.targets.length) - T0 + now;
      const outcome = submitAnswer(game, round, [...game.targets], now, undefined, [...game.colours]);
      expect(outcome.kind).toBe('continue');
      game = outcome.game;
    }
    const wrong = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((c) => !game.targets.includes(c))!;
    const end = submitAnswer(game, 4, [wrong], now + MIN_VIEW_MS + MIN_TAP_MS + 1, undefined, [0]);
    expect(end.kind).toBe('over');
    expect(end.game.score).toBe(3);
    expect(end.game.voided).toBe(false);
  });
});

describe('impossible results are rejected', () => {
  it('rejects answers that come back faster than a person could respond, and voids the game', () => {
    const game = newGame('u1', T0);
    const outcome = submitAnswer(game, 1, [...game.targets], T0 + 50);
    expect(outcome.kind).toBe('rejected');
    expect(outcome.game.voided).toBe(true);
    expect(outcome.game.score).toBe(0);
  });

  it('rejects taps made before the pattern could have been seen, even for a wrong answer', () => {
    const game = newGame('u1', T0);
    const wrong = [0, 1, 2, 3].find((c) => !game.targets.includes(c))!;
    expect(submitAnswer(game, 1, [wrong], T0).kind).toBe('rejected');
  });

  it('rejects answers to a round that was never issued', () => {
    const game = newGame('u1', T0);
    const outcome = submitAnswer(game, 5, [...game.targets], slow(2));
    expect(outcome.kind).toBe('rejected');
    expect(outcome.game.score).toBe(0);
    expect(outcome.game.voided).toBe(true);
  });

  it('rejects a game result that is submitted twice, leaving the first result unchanged', () => {
    const game = newGame('u1', T0);
    const wrong = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((c) => !game.targets.includes(c))!;
    const first = submitAnswer(game, 1, [wrong], slow(1));
    expect(first.kind).toBe('over');

    const again = submitAnswer(first.game, 1, [wrong], slow(1));
    expect(again.kind).toBe('rejected');
    expect(again.game).toBe(first.game);
  });

  it('rejects a finished game that is answered again with right taps, so its score cannot grow', () => {
    const game = newGame('u1', T0);
    const wrong = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((c) => !game.targets.includes(c))!;
    const over = submitAnswer(game, 1, [wrong], slow(1)).game;
    const again = submitAnswer(over, 1, [...game.targets], slow(2));
    expect(again.kind).toBe('rejected');
    expect(again.game.score).toBe(0);
  });

  it('rejects taps that are not lit cells in a round that is not finished', () => {
    const game = newGame('u1', T0);
    const [first] = game.targets;
    expect(submitAnswer(game, 1, [first], slow(1)).kind).toBe('rejected');
    expect(submitAnswer(game, 1, [first, first], slow(2)).kind).toBe('over');
    expect(submitAnswer(game, 1, [first, first, first], slow(3)).kind).toBe('rejected');
  });
});
