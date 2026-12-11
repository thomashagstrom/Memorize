import { afterEach, describe, expect, it, vi } from 'vitest';

import { createRemoteGame } from '@/lib/gameClient';

afterEach(() => vi.restoreAllMocks());

describe('a stored sign-in that can no longer be renewed', () => {
  it.each([
    'auth/invalid-refresh-token',
    'auth/user-token-expired',
    'auth/user-disabled',
    'auth/user-not-found',
  ])('is an expired session for %s, and no request is sent', async (code) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const game = createRemoteGame(() => Promise.reject(Object.assign(new Error('x'), { code })));
    await expect(game.start()).rejects.toMatchObject({
      status: 401,
      message: expect.stringContaining('Your session has expired, please sign in again.'),
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledWith('Could not get a sign-in token:', code);
  });

  it('still reports an unknown token failure as unreachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const game = createRemoteGame(() => Promise.reject(new Error('offline')));
    await expect(game.start()).rejects.toMatchObject({
      message: expect.stringContaining('could not be reached'),
    });
  });
});
