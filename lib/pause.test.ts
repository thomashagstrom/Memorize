import { describe, expect, it } from 'vitest';

import { MAX_PAUSE_MS, PAUSE_START_LEVEL, flashMsForRound, patternForRound, pauseMsForRound } from './gridFlash';
import { newGame, submitAnswer } from './gameSession';

const T0 = 1_000_000;

/** A game at `level`, as if the earlier rounds were won. */
const at = (level: number) => ({ ...newGame('u1', T0), ...patternForRound(level), level });

describe('pause levels', () => {
  it('has no pause below the pause starting level', () => {
    expect(pauseMsForRound(PAUSE_START_LEVEL - 1)).toBe(0);
    expect(patternForRound(PAUSE_START_LEVEL - 1).pauseMs).toBe(0);
  });

  it('makes the pause longer as the level rises, up to a maximum', () => {
    const pauses = Array.from({ length: 10 }, (_, i) => pauseMsForRound(PAUSE_START_LEVEL + i));
    expect(pauses[0]).toBeGreaterThan(0);
    expect(pauses[1]).toBeGreaterThan(pauses[0]);
    expect(Math.max(...pauses)).toBe(MAX_PAUSE_MS);
    expect(pauseMsForRound(PAUSE_START_LEVEL + 100)).toBe(MAX_PAUSE_MS);
    expect(patternForRound(PAUSE_START_LEVEL).pauseMs).toBe(pauseMsForRound(PAUSE_START_LEVEL));
  });

  it('rejects an answer sent before the pause for that round has ended', () => {
    const game = at(PAUSE_START_LEVEL);
    const flashEnd = T0 + flashMsForRound(game.level, game.targets.length);
    const early = submitAnswer(game, game.level, [...game.targets], flashEnd + pauseMsForRound(game.level) - 1);
    expect(early.kind).toBe('rejected');
    expect(early.game.voided).toBe(true);
  });

  it('accepts an answer sent after the pause has ended', () => {
    const game = at(PAUSE_START_LEVEL);
    const flashEnd = T0 + flashMsForRound(game.level, game.targets.length);
    const taps = game.reverse ? [...game.targets].reverse() : [...game.targets];
    const colours = game.reverse ? [...game.colours].reverse() : [...game.colours];
    const late = submitAnswer(game, game.level, taps, flashEnd + pauseMsForRound(game.level) + 1, undefined, colours);
    expect(late.kind).toBe('continue');
  });
});
