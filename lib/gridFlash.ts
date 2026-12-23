export const FIRST_GRID_SIZE = 3;
export const FIRST_ROUND_CELLS = 2;

export type Round = {
  /** Cells that were lit this round. */
  targets: number[];
  /** Cells the player has tapped so far. */
  taps: number[];
  /** Colour of each lit cell, parallel to `targets`; empty in a single-colour round. */
  colours?: number[];
  /** Colour the player gave each tapped cell, parallel to `taps`. */
  tapColours?: number[];
  /** How many colours this round's palette has; 0 below the colour starting level. */
  colourCount?: number;
  /** Whether the lit cells flash one at a time and must be tapped in the order of `targets`. */
  ordered?: boolean;
  /** In an order round, whether the cells must be tapped back in the opposite order to the flash. */
  reverse?: boolean;
  /** How long the grid stays blank after the flash before the player may answer, in milliseconds. */
  pauseMs?: number;
};

export type TapResult =
  | { kind: 'continue'; round: Round }
  | { kind: 'complete' }
  | { kind: 'wrong' };

/** The first round whose lit cells come in different colours; earlier rounds are single-colour. */
export const COLOUR_START_LEVEL = 4;

/**
 * The colours a lit cell can have from the colour starting level on; each has a glyph so
 * colour is never the only cue. Drawn from the Okabe-Ito colour-blind-safe palette, chosen
 * to stay tellable apart under protanopia, deuteranopia and tritanopia (no red/green pair).
 */
export const COLOURS = [
  { name: 'Blue', glyph: '●', className: 'bg-[#0072B2] text-white' },
  { name: 'Orange', glyph: '■', className: 'bg-[#E69F00] text-black' },
  { name: 'Bluish green', glyph: '▲', className: 'bg-[#009E73] text-black' },
  { name: 'Reddish purple', glyph: '◆', className: 'bg-[#CC79A7] text-black' },
] as const;

/** What a round shows: the lit cells and, parallel to them, each one's colour (an index into COLOURS; empty below the colour starting level). */
export type Pattern = { targets: number[]; colours: number[]; colourCount: number; ordered?: boolean; reverse?: boolean; pauseMs?: number };

/** The first round whose cells flash one at a time and must be tapped in that order; it comes after the colour count has reached every colour. */
export const ORDER_START_LEVEL = 8;

/** Whether a round flashes its cells in order and counts the tap order. */
export const isOrderLevel = (round: number) => round >= ORDER_START_LEVEL;

/** How long each cell stays lit in an order round, in milliseconds. */
export const ORDER_FLASH_MS = 700;

/** The first round with a blank pause between the flash and the player's turn. */
export const PAUSE_START_LEVEL = 12;
/** The pause grows by this much each level from the pause starting level. */
export const PAUSE_MS_PER_LEVEL = 1000;
/** The longest pause, in milliseconds. */
export const MAX_PAUSE_MS = 4000;

/** How long the grid stays blank after the flash before the player may answer: none below the pause starting level, then longer each level up to a maximum. Whole seconds, so the countdown counts in seconds. */
export function pauseMsForRound(round: number): number {
  if (round < PAUSE_START_LEVEL) return 0;
  return Math.min(PAUSE_MS_PER_LEVEL * (round - PAUSE_START_LEVEL + 1), MAX_PAUSE_MS);
}

/** How long a round's flash lasts, in milliseconds: one cell at a time in an order round, otherwise all together. */
export function flashMsForRound(round: number, cells: number): number {
  return isOrderLevel(round) ? ORDER_FLASH_MS * cells : viewMsForCells(cells);
}

/** Whether lit cells have colours in a round. */
export const hasColours = (round: number) => round >= COLOUR_START_LEVEL;

/** How many colours a round at the colour starting level or later uses: 2 at the start, growing by one a level up to every colour in COLOURS. */
export function colourCountForRound(round: number): number {
  if (!hasColours(round)) return 0;
  return Math.min(2 + (round - COLOUR_START_LEVEL), COLOURS.length);
}

/** Picks a colour, from the first `colourCount` of COLOURS, for each of `count` cells. */
export function pickColours(count: number, colourCount: number, random: () => number = Math.random): number[] {
  return Array.from({ length: count }, () => Math.floor(random() * colourCount));
}

/** The pattern of a round: cells first, then colours, then whether it is reverse, all from the same random function, so a round's cells never depend on what is drawn after them. */
export function patternForRound(round: number, random?: () => number): Pattern {
  const rand = random ?? Math.random;
  const targets = pickCells(cellsForRound(round), gridSizeForRound(round), rand);
  const colourCount = colourCountForRound(round);
  const ordered = isOrderLevel(round);
  return {
    targets,
    colours: colourCount > 0 ? pickColours(targets.length, colourCount, rand) : [],
    colourCount,
    ordered,
    reverse: ordered && rand() < 0.5,
    pauseMs: pauseMsForRound(round),
  };
}

/** Picks `count` distinct cells out of a `size` × `size` grid. */
export function pickCells(count: number, size: number, random: () => number = Math.random): number[] {
  const cellCount = size * size;
  const cells = Array.from({ length: cellCount }, (_, i) => i);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return cells.slice(0, Math.min(count, cellCount));
}

/** A deterministic random function in [0, 1) for a text seed (FNV-1a hash feeding mulberry32). */
export function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The UTC day a moment falls on, as `YYYY-MM-DD`: the daily challenge changes at midnight UTC. */
export function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Growth in lit cells per round; the one setting to change to tune how fast patterns grow. */
export const CELL_GROWTH_RATE = 0.25;

/** Number of cells lit in a round (rounds start at 1); about 25% more each round, rounded up, at least one more. */
export function cellsForRound(round: number): number {
  let cells = FIRST_ROUND_CELLS;
  for (let r = 1; r < round; r++) cells = Math.max(cells + 1, Math.ceil(cells * (1 + CELL_GROWTH_RATE)));
  return cells;
}

export const BASE_VIEW_MS = 1200;
export const VIEW_MS_PER_EXTRA_CELL = 250;

/** How long a pattern of `cells` lit cells stays visible: longer for a larger pattern. */
export function viewMsForCells(cells: number): number {
  return BASE_VIEW_MS + VIEW_MS_PER_EXTRA_CELL * Math.max(0, cells - FIRST_ROUND_CELLS);
}

/** Side of the grid in a round: the smallest one where the lit cells cover at most half of it. */
export function gridSizeForRound(round: number): number {
  let size = FIRST_GRID_SIZE;
  while (cellsForRound(round) * 2 > size * size) size++;
  return size;
}

export function startRound(round: number, random?: () => number): Round {
  return { ...patternForRound(round, random), taps: [], tapColours: [] };
}

/** Applies a tap: a lit cell not yet tapped, in the right colour when the round has colours, is right; anything else ends the game. */
export function tapCell(round: Round, cell: number, colour?: number): TapResult {
  const at = round.targets.indexOf(cell);
  if (at < 0 || round.taps.includes(cell)) return { kind: 'wrong' };
  const expected = round.reverse
    ? round.targets[round.targets.length - 1 - round.taps.length]
    : round.targets[round.taps.length];
  if (round.ordered && expected !== cell) return { kind: 'wrong' };
  if (round.colours?.length && round.colours[at] !== colour) return { kind: 'wrong' };
  const taps = [...round.taps, cell];
  if (taps.length === round.targets.length) return { kind: 'complete' };
  return { kind: 'continue', round: { ...round, taps, tapColours: [...(round.tapColours ?? []), colour ?? 0] } };
}
