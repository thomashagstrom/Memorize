'use client';

import { useEffect, useState } from 'react';

import type { SavedGame } from '@/lib/gameClient';
import {
  COLOURS,
  gridSizeForRound,
  ORDER_FLASH_MS,
  patternForRound,
  startRound,
  tapCell,
  viewMsForCells,
  type Pattern,
  type Round,
} from '@/lib/gridFlash';

type Phase = 'idle' | 'loading' | 'notice' | 'showing' | 'pause' | 'input' | 'feedback' | 'over';

/** Browser storage key remembering that the player has been told the order counts. */
const ORDER_NOTICE_KEY = 'grid-flash-order-notice-seen';

/** How long the correct/wrong banner stays up before the next round (or game over) takes over. */
export const FEEDBACK_MS = 700;

/** Grid Flash: watch the lit cells, then tap them from memory. */
export default function GridFlash({
  flashMs,
  onGameOver,
  remote,
}: {
  flashMs?: number;
  onGameOver?: (score: number) => void;
  /** When given, the server issues every round and scores the answers. */
  remote?: SavedGame;
}) {
  const [level, setLevel] = useState(1);
  // The first round is drawn on Play, not while rendering, so prerender and hydration agree.
  const [round, setRound] = useState<Round>({ targets: [], taps: [] });
  const [phase, setPhase] = useState<Phase>('idle');
  const [startFailed, setStartFailed] = useState(false);
  // The colour the next tapped cell gets in a colour round.
  const [colour, setColour] = useState(0);
  // Which cell of an order round is lit while it is being shown.
  const [step, setStep] = useState(0);
  // Whole seconds left of the pause between the flash and the player's turn.
  const [countdown, setCountdown] = useState(0);
  const [orderNoticeSeen, setOrderNoticeSeen] = useState(false);
  // Set while the correct/wrong banner is shown, before the next round (or game over) starts.
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const [pendingNext, setPendingNext] = useState<Pattern | 'over' | null>(null);
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(query.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);

  /** Moves from the flash to the blank pause when the round has one, otherwise straight to the player's turn. */
  function endFlash() {
    const seconds = Math.ceil((round.pauseMs ?? 0) / 1000);
    if (seconds > 0) {
      setCountdown(seconds);
      setPhase('pause');
    } else {
      setPhase('input');
    }
  }

  useEffect(() => {
    if (phase !== 'pause') return;
    const timer = setTimeout(() => (countdown > 1 ? setCountdown(countdown - 1) : setPhase('input')), 1000);
    return () => clearTimeout(timer);
  }, [phase, countdown]);

  useEffect(() => {
    if (phase !== 'showing') return;
    if (round.ordered) {
      // One cell at a time, each lit for ORDER_FLASH_MS, then the player's turn.
      const timer = setTimeout(
        () => (step + 1 < round.targets.length ? setStep(step + 1) : endFlash()),
        flashMs ?? ORDER_FLASH_MS,
      );
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(endFlash, flashMs ?? viewMsForCells(round.targets.length));
    return () => clearTimeout(timer);
  }, [phase, round, flashMs, step]);

  /** Starts showing a round; the first order round of this browser is announced first. */
  function show(pattern: Pattern) {
    setStep(0);
    let seen = true;
    if (pattern.ordered) {
      try {
        seen = localStorage.getItem(ORDER_NOTICE_KEY) === '1';
        if (!seen) localStorage.setItem(ORDER_NOTICE_KEY, '1');
      } catch {
        seen = orderNoticeSeen;
      }
      setOrderNoticeSeen(true);
    }
    setPhase(pattern.ordered && !seen && !orderNoticeSeen ? 'notice' : 'showing');
  }

  function endGame() {
    setPhase('over');
    onGameOver?.(level - 1);
  }

  function nextRound(pattern: Pattern) {
    setLevel(level + 1);
    setColour(0);
    setRound({ ...pattern, taps: [], tapColours: [] });
    show(pattern);
  }

  /** Shows the correct/wrong banner, then moves on to the next round or game over. */
  function showResult(outcome: 'correct' | 'wrong', next: Pattern | 'over') {
    setFeedback(outcome);
    setPendingNext(next);
    setPhase('feedback');
  }

  useEffect(() => {
    if (phase !== 'feedback') return;
    const timer = setTimeout(() => {
      setFeedback(null);
      if (pendingNext === 'over') endGame();
      else if (pendingNext) nextRound(pendingNext);
      setPendingNext(null);
    }, FEEDBACK_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function onTap(cell: number) {
    if (phase !== 'input') return;
    const result = tapCell(round, cell, colour);
    if (result.kind === 'continue') {
      setRound(result.round);
      return;
    }
    if (!remote) {
      if (result.kind === 'wrong') showResult('wrong', 'over');
      else showResult('correct', patternForRound(level + 1));
      return;
    }
    // The server judges the taps and issues the next round, if any.
    setPhase('loading');
    remote.answer([...round.taps, cell], coloured ? [...(round.tapColours ?? []), colour] : undefined).then(
      (reply) => (reply.kind === 'continue' ? showResult('correct', reply) : showResult('wrong', 'over')),
      endGame,
    );
  }

  function newGame() {
    setLevel(1);
    if (!remote) {
      setRound(startRound(1));
      show({ targets: [], colours: [], colourCount: 0 });
      return;
    }
    setPhase('loading');
    remote.start().then(
      (pattern) => {
        setStartFailed(false);
        setColour(0);
        setRound({ ...pattern, taps: [], tapColours: [] });
        show(pattern);
      },
      () => {
        setStartFailed(true);
        setPhase('idle');
      },
    );
  }

  const coloured = (round.colours?.length ?? 0) > 0;
  const colourCount = round.colourCount ?? 0;
  const palette = COLOURS.slice(0, colourCount);

  // Score is the number of rounds completed.
  const score = level - 1;

  if (phase === 'idle') {
    return (
      <section className="flex flex-col items-center gap-4" aria-label="Grid Flash">
        <p>Test your memory</p>
        <button
          className="rounded bg-blue-700 px-6 py-3 text-white hover:bg-blue-800"
          onClick={newGame}
        >
          {startFailed ? 'Try again' : 'Play'}
        </button>
      </section>
    );
  }

  if (phase === 'over') {
    return (
      <section className="flex flex-col items-center gap-4" aria-label="Game over">
        <h2 className="text-2xl font-bold">Game over</h2>
        <p>
          Final score: <strong data-testid="final-score">{score}</strong>
        </p>
        <button
          className="rounded bg-blue-700 px-6 py-3 text-white hover:bg-blue-800"
          onClick={newGame}
        >
          Play again
        </button>
      </section>
    );
  }

  const size = gridSizeForRound(level);
  const flashingCell = round.ordered && phase === 'showing' ? round.targets[step] : undefined;

  return (
    <section className="flex w-full flex-col items-center gap-2" aria-label="Grid Flash">
      <div className="flex flex-wrap justify-center gap-x-3 text-sm">
      <p>Round {level}</p>
      <p>Cells to remember: {round.targets.length}</p>
      {coloured && <p data-testid="colour-count">Colours: {colourCount}</p>}
      {round.reverse && (phase === 'showing' || phase === 'input') && (
        <p data-testid="reverse-label" className="font-bold">
          Reverse
        </p>
      )}
      </div>
      {phase === 'notice' && (
        <div role="alert" className="flex flex-col items-center gap-2">
          <p data-testid="order-notice">
            From now on the order counts: squares light up one after another, and you must tap them in the same order.
          </p>
          <button
            className="rounded bg-blue-700 px-6 py-3 text-white hover:bg-blue-800"
            onClick={() => setPhase('showing')}
          >
            Show me
          </button>
        </div>
      )}
      <p aria-live="polite">
        {phase === 'loading'
          ? 'Loading…'
          : phase === 'showing'
            ? 'Watch…'
            : phase === 'pause'
              ? 'Hold the pattern in your head…'
              : phase === 'notice' || phase === 'feedback'
                ? ''
                : 'Your turn'}
      </p>
      {phase === 'feedback' && feedback && (
        <div
          role="status"
          data-testid="feedback-banner"
          data-feedback={feedback}
          className={`rounded px-4 py-2 text-lg font-bold text-white ${
            feedback === 'correct' ? 'bg-green-700' : 'bg-red-700'
          } ${reducedMotion ? '' : feedback === 'correct' ? 'animate-pulse' : 'animate-bounce'}`}
        >
          {feedback === 'correct' ? '✓ Correct!' : '✕ Missed'}
        </div>
      )}
      {phase === 'pause' && (
        <p data-testid="pause-countdown" className="text-2xl font-bold">
          {countdown}
        </p>
      )}
      {/* The grid's side is capped by the screen height too, so grid and colour buttons fit without scrolling. */}
      <div className="flex w-full flex-col items-center gap-2 landscape:flex-row landscape:justify-center landscape:gap-6">
      <div
        className="grid w-[min(100%,var(--grid-max),calc(100dvh-18rem))] gap-1 landscape:w-[min(var(--grid-max),calc(100dvh-14rem),calc(100vw-16rem))]"
        style={
          {
            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
            '--grid-max': `${size * 5}rem`,
          } as React.CSSProperties
        }
      >
        {Array.from({ length: size * size }, (_, cell) => {
          const lit =
            (phase === 'showing' && (round.ordered ? flashingCell === cell : round.targets.includes(cell))) ||
            (phase === 'input' && round.taps.includes(cell));
          const shownColour =
            coloured && lit
              ? phase === 'showing'
                ? round.colours?.[round.targets.indexOf(cell)]
                : round.tapColours?.[round.taps.indexOf(cell)]
              : undefined;
          const shown = shownColour === undefined ? undefined : COLOURS[shownColour];
          return (
            <button
              key={cell}
              aria-label={`Cell ${cell + 1}`}
              data-lit={lit}
              disabled={phase !== 'input'}
              onClick={() => onTap(cell)}
              className={`aspect-square w-full rounded border-2 border-blue-900 ${
                shown ? shown.className : lit ? 'bg-yellow-300' : 'bg-slate-200'
              } text-2xl font-bold`}
            >
              {shown?.glyph}
            </button>
          );
        })}
      </div>
      {coloured && (
        <div role="radiogroup" aria-label="Colour" className="flex flex-wrap justify-center gap-2 landscape:flex-col">
          {palette.map((c, i) => (
            <button
              key={c.name}
              role="radio"
              aria-checked={colour === i}
              disabled={phase !== 'input'}
              onClick={() => setColour(i)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowDown' && e.key !== 'ArrowLeft' && e.key !== 'ArrowUp') {
                  return;
                }
                e.preventDefault();
                const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown';
                const next = (i + (forward ? 1 : -1) + palette.length) % palette.length;
                setColour(next);
                (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
              }}
              className={`min-h-12 min-w-12 rounded px-3 disabled:opacity-60 ${c.className} ${
                colour === i ? 'ring-4 ring-slate-900 ring-offset-2' : ''
              }`}
            >
              {c.glyph} {c.name}
            </button>
          ))}
        </div>
      )}
      </div>
    </section>
  );
}
