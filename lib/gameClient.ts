import type { Pattern } from '@/lib/gridFlash';
import { describeRouteError } from '@/lib/route-errors';

/** A failed request, carrying the plain sentence to show the player. */
export class RequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'RequestError';
  }
}

/** Firebase codes that mean the stored sign-in can no longer be renewed. */
const SESSION_ENDED_CODES = new Set([
  'auth/invalid-refresh-token',
  'auth/user-token-expired',
  'auth/user-disabled',
  'auth/user-not-found',
]);

/** What the game needs from the server: it issues each round and scores the answers. */
export type RemoteGame = {
  /** Starts a game and resolves to the first round's pattern. */
  start(): Promise<Pattern>;
  /** Sends the taps (and their colours, in a colour round) made in the current round. Rejects when the server refuses them. */
  answer(
    taps: number[],
    colours?: number[],
  ): Promise<({ kind: 'continue' } & Pattern) | { kind: 'over'; best: number }>;
};

/** A game played against the server's API, signed in with the player's ID token. */
export function createRemoteGame(getToken: () => Promise<string>, daily = false): RemoteGame {
  let gameId = '';
  let round = 0;

  async function post<T>(path: string, body?: unknown): Promise<T> {
    // The token is fetched outside the try below: a stored sign-in that can no longer be renewed
    // is an expired session, not a server that cannot be reached.
    let token: string;
    try {
      token = await getToken();
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      console.error('Could not get a sign-in token:', code ?? 'unknown');
      if (code && SESSION_ENDED_CODES.has(code)) throw new RequestError(describeRouteError(401), 401);
      throw new RequestError(describeRouteError());
    }
    let res: Response;
    try {
      res = await fetch(path, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new RequestError(describeRouteError());
    }
    if (!res.ok) {
      const detail = (await res.json().catch(() => null)) as { step?: string; ref?: string } | null;
      throw new RequestError(describeRouteError(res.status, detail), res.status);
    }
    return (await res.json()) as T;
  }

  return {
    async start() {
      const game = await post<{ gameId: string; round: number } & Partial<Pattern> & { targets: number[] }>(
        '/api/game/start',
        { daily },
      );
      gameId = game.gameId;
      round = game.round;
      return {
        targets: game.targets,
        colours: game.colours ?? [],
        colourCount: game.colourCount ?? 0,
        ordered: game.ordered ?? false,
        reverse: game.reverse ?? false,
      };
    },
    async answer(taps, colours) {
      const result = await post<
        ({ kind: 'continue'; round: number } & Pattern) | { kind: 'over'; best: number }
      >('/api/game/answer', { gameId, round, taps, ...(colours?.length ? { colours } : {}) });
      if (result.kind === 'continue') {
        round = result.round;
        return {
          kind: 'continue',
          targets: result.targets,
          colours: result.colours ?? [],
          colourCount: result.colourCount ?? 0,
          ordered: result.ordered ?? false,
          reverse: result.reverse ?? false,
        };
      }
      return { kind: 'over', best: result.best };
    },
  };
}
