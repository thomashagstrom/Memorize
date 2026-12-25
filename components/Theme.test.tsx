import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import GridFlash from './GridFlash';
import { COLOURS } from '@/lib/gridFlash';

const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8');
const token = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`missing theme token --${name}`);
  return m[1].toLowerCase();
};
const rule = (selector: string) => css.match(new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';

const channel = (v: number) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const luminance = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const distance = (a: string, b: string) => {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  return Math.hypot((x >> 16) - (y >> 16), ((x >> 8) & 255) - ((y >> 8) & 255), (x & 255) - (y & 255));
};
const levelColours = COLOURS.map((c) => c.className.match(/bg-\[(#[0-9A-Fa-f]{6})\]/)![1].toLowerCase());

afterEach(cleanup);

describe('shared theme', () => {
  it('the Play button is the most prominent element, using the primary colour and the largest button size', () => {
    render(<GridFlash />);
    const play = screen.getByRole('button', { name: 'Play' });
    expect(play.className).toContain('btn-primary');
    expect(play.className).toContain('btn-lg');
    expect(rule('.btn-primary')).toContain('var(--primary)');
    expect(rule('.btn-lg')).toContain('min-height: 4rem');
  });

  it('theme text and button colours meet WCAG AA contrast against their backgrounds', () => {
    const pairs: [string, string][] = [
      ['foreground', 'background'],
      ['muted', 'background'],
      ['muted', 'surface'],
      ['foreground', 'surface'],
      ['primary-foreground', 'primary'],
      ['secondary-foreground', 'secondary'],
      ['accent', 'background'],
      ['accent-foreground', 'accent'],
    ];
    for (const [fg, bg] of pairs) {
      expect(contrast(token(fg), token(bg)), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('theme background and button colours never equal or come close to a colour-level colour', () => {
    for (const name of ['background', 'surface', 'primary', 'secondary']) {
      for (const level of levelColours) {
        expect(token(name)).not.toBe(level);
        expect(distance(token(name), level), `${name} vs ${level}`).toBeGreaterThan(60);
      }
    }
  });
});
