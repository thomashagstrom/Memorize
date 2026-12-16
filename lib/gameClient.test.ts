import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSavedGame, SESSION_EXPIRED, START_FAILED } from '@/lib/gameClient';

const store = vi.hoisted(() => ({ claimDailyAttempt: vi.fn(), saveResult: vi.fn() }));
vi.mock('@/lib/scoreStore', () => store);

const player = { uid: 'alice', displayName: 'Alice' };
const signedIn = () => Promise.resolve('token');

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-05-04T12:00:00Z') });
  store.claimDailyAttempt.mockReset().mockResolvedValue(true);
  store.saveResult.mockReset().mockResolvedValue(7);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Long enough that no answer looks faster than a person. */
const think = () => vi.advanceTimersByTime(10_000);
const wrongCell = (targets: number[]) => [0, 1, 2, 3, 4, 5, 6, 7, 8].find((c) => !targets.includes(c))!;

describe('a saved game', () => {
  it('moves to the next round on the right taps and saves the score when the game ends', async () => {
    const game = createSavedGame(player, signedIn);
    const first = await game.start();
    think();
    const second = await game.answer(first.targets);
    expect(second).toMatchObject({ kind: 'continue' });
    expect(store.saveResult).not.toHaveBeenCalled();
    think();
    const over = await game.answer([wrongCell((second as { targets: number[] }).targets)]);
    expect(over).toEqual({ kind: 'over', best: 7 });
    expect(store.saveResult).toHaveBeenCalledWith(player, 1, undefined);
  });

  it('tells the player when a round is to be tapped back in reverse', async () => {
    // A random value this low makes every order round a reverse one.
    vi.spyOn(Math, 'random').mockReturnValue(0.1);
    const game = createSavedGame(player, signedIn);
    let pattern = await game.start();
    let colours: number[] = pattern.colours;
    for (let round = 1; !pattern.ordered; round++) {
      think();
      pattern = (await game.answer(pattern.targets, colours)) as typeof pattern;
      colours = pattern.colours;
    }
    expect(pattern.reverse).toBe(true);
    think();
    const back = [...pattern.targets].reverse();
    const next = await game.answer(back, [...colours].reverse());
    expect(next).toMatchObject({ kind: 'continue' });
  });

  it('counts the first daily game of the day and not a later one', async () => {
    const counted = createSavedGame(player, signedIn, true);
    const pattern = await counted.start();
    think();
    await counted.answer([wrongCell(pattern.targets)]);
    expect(store.saveResult).toHaveBeenLastCalledWith(player, 0, '2026-05-04');

    store.claimDailyAttempt.mockResolvedValue(false);
    const practice = createSavedGame(player, signedIn, true);
    const again = await practice.start();
    expect(again.targets).toEqual(pattern.targets);
    think();
    await practice.answer([wrongCell(again.targets)]);
    expect(store.saveResult).toHaveBeenLastCalledWith(player, 0, undefined);
  });

  it('saves nothing for taps that come back faster than a person could make them', async () => {
    const game = createSavedGame(player, signedIn);
    const pattern = await game.start();
    await expect(game.answer(pattern.targets)).rejects.toThrow('do not add up');
    expect(store.saveResult).not.toHaveBeenCalled();
  });

  it.each([
    'auth/invalid-refresh-token',
    'auth/user-token-expired',
    'auth/user-disabled',
    'auth/user-not-found',
  ])('reports %s as an expired session', async (code) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const game = createSavedGame(player, () => Promise.reject(Object.assign(new Error('x'), { code })));
    await expect(game.start()).rejects.toMatchObject({ status: 401, message: SESSION_EXPIRED });
  });

  it('keeps the reason in the log when the attempt cannot be recorded', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const denied = Object.assign(new Error('denied'), { code: 'permission-denied' });
    store.claimDailyAttempt.mockRejectedValue(denied);
    await expect(createSavedGame(player, signedIn, true).start()).rejects.toMatchObject({
      message: START_FAILED,
    });
    expect(log).toHaveBeenCalledWith('[game:start]', 'permission-denied', denied);
  });
});
