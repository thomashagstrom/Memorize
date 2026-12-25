import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import GridFlash from './GridFlash';
import { cellsForRound, COLOUR_START_LEVEL, COLOURS, ORDER_START_LEVEL } from '@/lib/gridFlash';

const cells = () => screen.getAllByRole('button', { name: /^Cell / });
const litIndexes = () =>
  cells().flatMap((c, i) => (c.getAttribute('data-lit') === 'true' ? [i] : []));
const hide = () => act(() => void vi.advanceTimersByTime(5000));
const play = () => fireEvent.click(screen.getByRole('button', { name: 'Play' }));
const FEEDBACK_MS = 700;
const advanceFeedback = () => act(() => void vi.advanceTimersByTime(FEEDBACK_MS));

/** Reads the lit cells, hides them, taps them all, then waits out the feedback banner. */
function playRoundCorrectly() {
  const lit = litIndexes();
  hide();
  lit.forEach((i) => fireEvent.click(cells()[i]));
  advanceFeedback();
  return lit;
}

/** Reads the lit cells and, in a colour round, each one's glyph, hides them, picks the matching colour, taps each cell, then waits out the feedback banner. */
function playColourRoundCorrectly() {
  const litCells = cells().map((c, i) => ({ i, lit: c.getAttribute('data-lit') === 'true', glyph: c.textContent }));
  const lit = litCells.filter((c) => c.lit);
  hide();
  lit.forEach(({ i, glyph }) => {
    if (glyph) fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${glyph}`) }));
    fireEvent.click(cells()[i]);
  });
  advanceFeedback();
  return lit.map((c) => c.i);
}

/** Dismisses the order notice if shown, reads the flashed cells one at a time, then leaves the round ready for input. */
function playOrderedRound(length: number) {
  const notice = screen.queryByTestId('order-notice');
  if (notice) fireEvent.click(screen.getByRole('button', { name: 'Show me' }));
  const seq: number[] = [];
  for (let i = 0; i < length; i++) {
    seq.push(litIndexes()[0]);
    act(() => void vi.advanceTimersByTime(700));
  }
  return seq;
}

describe('Grid Flash', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows no cells until the player presses Play', () => {
    render(<GridFlash />);
    expect(screen.queryAllByRole('button', { name: /^Cell / })).toHaveLength(0);
    play();
    expect(cells()).toHaveLength(9);
  });

  it('lights up cells, hides them, then lets the player tap', () => {
    render(<GridFlash />);
    play();
    expect(litIndexes()).toHaveLength(2);
    expect(cells().every((c) => (c as HTMLButtonElement).disabled)).toBe(true);
    hide();
    expect(litIndexes()).toHaveLength(0);
    expect(cells().every((c) => !(c as HTMLButtonElement).disabled)).toBe(true);
  });

  it('shows the round number and the number of cells to remember during play', () => {
    render(<GridFlash />);
    play();
    expect(screen.getByText('Round 1')).toBeTruthy();
    expect(screen.getByText('Cells to remember: 2')).toBeTruthy();
    playRoundCorrectly();
    expect(screen.getByText('Round 2')).toBeTruthy();
    expect(screen.getByText('Cells to remember: 3')).toBeTruthy();
  });

  it('keeps a larger pattern visible longer than the first round', () => {
    render(<GridFlash />);
    play();
    playRoundCorrectly();
    act(() => void vi.advanceTimersByTime(1200));
    expect(litIndexes()).toHaveLength(3);
  });

  it('adds one more lit cell after a fully correct round', () => {
    render(<GridFlash />);
    play();
    playRoundCorrectly();
    expect(litIndexes()).toHaveLength(3);
    expect(screen.queryByText('Game over')).toBeNull();
  });

  it('ends the game on the first wrong answer and shows the score of rounds completed', () => {
    render(<GridFlash />);
    play();
    playRoundCorrectly();
    const lit = litIndexes();
    hide();
    const wrong = cells().findIndex((_, i) => !lit.includes(i));
    fireEvent.click(cells()[wrong]);
    advanceFeedback();
    expect(screen.getByText('Game over')).toBeTruthy();
    expect(screen.getByTestId('final-score').textContent).toBe('1');
  });

  it('does not end the game on a correct tap', () => {
    render(<GridFlash />);
    play();
    const lit = litIndexes();
    hide();
    fireEvent.click(cells()[lit[0]]);
    expect(screen.queryByText('Game over')).toBeNull();
  });

  it('shows the current level colour count before the pattern flashes, growing at later colour levels', () => {
    render(<GridFlash />);
    play();
    for (let round = 1; round < COLOUR_START_LEVEL; round++) playRoundCorrectly();
    // The colour count is visible as soon as the round starts, before `hide()` ends the watch phase.
    expect(screen.getByTestId('colour-count').textContent).toBe('Colours: 2');
    playColourRoundCorrectly();
    expect(screen.getByTestId('colour-count').textContent).toBe('Colours: 3');
  });

  it('does not show a colour count below the colour starting level', () => {
    render(<GridFlash />);
    play();
    expect(screen.queryByTestId('colour-count')).toBeNull();
  });

  it('keeps the colour buttons next to the grid, in the same place, for the whole colour round', () => {
    render(<GridFlash />);
    play();
    for (let round = 1; round < COLOUR_START_LEVEL; round++) playRoundCorrectly();
    // Already there while the pattern flashes, so the layout does not jump when the answer phase starts.
    const group = screen.getByRole('radiogroup', { name: 'Colour' });
    const grid = cells()[0].parentElement!;
    expect(group.parentElement).toBe(grid.parentElement);
    expect(screen.getAllByRole('radio').every((r) => (r as HTMLButtonElement).disabled)).toBe(true);
    hide();
    expect(screen.getByRole('radiogroup', { name: 'Colour' })).toBe(group);
    expect(screen.getAllByRole('radio').every((r) => !(r as HTMLButtonElement).disabled)).toBe(true);
  });

  it('caps the grid by the screen height and keeps every colour button at least 44px', () => {
    render(<GridFlash />);
    play();
    for (let round = 1; round < COLOUR_START_LEVEL; round++) playRoundCorrectly();
    expect(cells()[0].parentElement!.className).toContain('100dvh');
    screen.getAllByRole('radio').forEach((r) => expect(r.className).toMatch(/min-h-12 min-w-12/));
  });

  it('shows no colour buttons on a round without colours', () => {
    render(<GridFlash />);
    play();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('starts a new game from the game over screen', () => {
    render(<GridFlash />);
    play();
    const lit = litIndexes();
    hide();
    fireEvent.click(cells().find((_, i) => !lit.includes(i))!);
    advanceFeedback();
    expect(screen.getByTestId('final-score').textContent).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    expect(screen.queryByText('Game over')).toBeNull();
    expect(litIndexes()).toHaveLength(2);
  });

  it('gives every colour a distinct glyph and class, with no red/green pair', () => {
    const glyphs = COLOURS.map((c) => c.glyph);
    const classes = COLOURS.map((c) => c.className);
    expect(new Set(glyphs).size).toBe(COLOURS.length);
    expect(new Set(classes).size).toBe(COLOURS.length);
    const redGreen = ['red', 'green'];
    const names = COLOURS.map((c) => c.name.toLowerCase());
    expect(redGreen.every((n) => !names.includes(n))).toBe(true);
  });

  it('lets the player pick a colour with the arrow keys as well as by clicking', () => {
    render(<GridFlash />);
    play();
    for (let round = 1; round < COLOUR_START_LEVEL; round++) playRoundCorrectly();
    hide();
    const radios = screen.getAllByRole('radio');
    radios[0].focus();
    fireEvent.keyDown(radios[0], { key: 'ArrowRight' });
    expect(document.activeElement).toBe(radios[1]);
    expect(radios[1].getAttribute('aria-checked')).toBe('true');
    expect(radios[0].getAttribute('aria-checked')).toBe('false');
    fireEvent.keyDown(radios[1], { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(radios[0]);
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
  });

  it('shows a Reverse label while a reverse round flashes and is tapped, and accepts the pattern tapped back', () => {
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<GridFlash />);
    play();
    for (let round = 1; round < ORDER_START_LEVEL; round++) {
      if (round < COLOUR_START_LEVEL) playRoundCorrectly();
      else playColourRoundCorrectly();
    }
    const seq = playOrderedRound(cellsForRound(ORDER_START_LEVEL));
    expect(screen.getByTestId('reverse-label')).toBeTruthy();
    [...seq].reverse().forEach((i) => fireEvent.click(cells()[i]));
    advanceFeedback();
    expect(screen.getByText(`Round ${ORDER_START_LEVEL + 1}`)).toBeTruthy();
    randomSpy.mockRestore();
  });

  it('does not show a Reverse label in a forward order round', () => {
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    render(<GridFlash />);
    play();
    for (let round = 1; round < ORDER_START_LEVEL; round++) {
      if (round < COLOUR_START_LEVEL) playRoundCorrectly();
      else playColourRoundCorrectly();
    }
    playOrderedRound(cellsForRound(ORDER_START_LEVEL));
    expect(screen.queryByTestId('reverse-label')).toBeNull();
    randomSpy.mockRestore();
  });

  it('shows a Correct! banner beside the round and score line after a correct round, then hides it before the next round starts', () => {
    render(<GridFlash />);
    play();
    const lit = litIndexes();
    hide();
    lit.forEach((i) => fireEvent.click(cells()[i]));
    expect(screen.getByText('Round 1')).toBeTruthy();
    const banner = screen.getByTestId('feedback-banner');
    expect(banner.textContent).toContain('Correct!');
    expect(banner.getAttribute('data-feedback')).toBe('correct');
    expect(screen.queryByText('Watch…')).toBeNull();
    advanceFeedback();
    expect(screen.queryByTestId('feedback-banner')).toBeNull();
    expect(screen.getByText('Round 2')).toBeTruthy();
  });

  it('shows a Missed banner after a wrong tap, before the Game over screen appears', () => {
    render(<GridFlash />);
    play();
    const lit = litIndexes();
    hide();
    const wrong = cells().findIndex((_, i) => !lit.includes(i));
    fireEvent.click(cells()[wrong]);
    const banner = screen.getByTestId('feedback-banner');
    expect(banner.textContent).toContain('Missed');
    expect(banner.getAttribute('data-feedback')).toBe('wrong');
    expect(screen.queryByText('Game over')).toBeNull();
    advanceFeedback();
    expect(screen.getByText('Game over')).toBeTruthy();
  });

  it('keeps the same feedback colours and label under reduced motion, with the animation switched off', () => {
    const matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    vi.stubGlobal('matchMedia', matchMedia);
    render(<GridFlash />);
    play();
    const lit = litIndexes();
    hide();
    lit.forEach((i) => fireEvent.click(cells()[i]));
    const banner = screen.getByTestId('feedback-banner');
    expect(banner.textContent).toContain('Correct!');
    expect(banner.className).toContain('bg-green-700');
    expect(banner.className).not.toMatch(/\banimate-(pulse|bounce)\b/);
    vi.unstubAllGlobals();
  });
});
