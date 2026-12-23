import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GridFlash from './GridFlash';
import type { SavedGame } from '@/lib/gameClient';

const cells = () => screen.getAllByRole('button', { name: /^Cell / });
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

/** A game whose first round has a two second pause. */
const remote: SavedGame = {
  start: () => Promise.resolve({ targets: [0, 1], colours: [], colourCount: 0, pauseMs: 2000 }),
  answer: () => Promise.resolve({ kind: 'over', best: 0 }),
};

describe('Grid Flash pause', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  async function startAndFlash() {
    render(<GridFlash remote={remote} flashMs={1000} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await act(async () => {});
    advance(1000);
  }

  it('blanks the grid after the flash and shows a countdown, ignoring taps until it ends', async () => {
    await startAndFlash();
    expect(screen.getByTestId('pause-countdown').textContent).toBe('2');
    expect(cells().every((c) => c.getAttribute('data-lit') === 'false')).toBe(true);
    expect(cells().every((c) => (c as HTMLButtonElement).disabled)).toBe(true);

    advance(1000);
    expect(screen.getByTestId('pause-countdown').textContent).toBe('1');
    expect(cells().every((c) => (c as HTMLButtonElement).disabled)).toBe(true);

    advance(1000);
    expect(screen.queryByTestId('pause-countdown')).toBeNull();
    expect(cells().every((c) => !(c as HTMLButtonElement).disabled)).toBe(true);
  });
});
