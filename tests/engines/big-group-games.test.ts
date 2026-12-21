import { describe, it, expect } from 'vitest';
import { nextTurn, playSlip, type Settings } from '../../apps/web/src/games/fishbowl/game';
import { COLOR, deal, hostages } from '../../apps/web/src/games/two-rooms/game';
import { MISSIONS, takeOut, targetOf, type Ring } from '../../apps/web/src/games/assassin/game';
import { combine, groupAnswers, herdOf, normalize, oddOneOut, QUESTIONS, winnerOf } from '../../apps/web/src/games/herd/game';
import { crowned, PROMPTS, tally } from '../../apps/web/src/games/most-likely/game';
import { FIND, hasLine, newCard } from '../../apps/web/src/games/bingo/game';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

it('no prompt is repeated in any deck', () => {
  for (const deck of [MISSIONS, QUESTIONS, PROMPTS, FIND]) expect(new Set(deck).size).toBe(deck.length);
});

describe('Fishbowl', () => {
  it('removes a guessed slip and sends a skipped one to the bottom', () => {
    expect(playSlip(['a', 'b', 'c'], true)).toEqual(['b', 'c']);
    expect(playSlip(['a', 'b', 'c'], false)).toEqual(['b', 'c', 'a']);
  });
  it('gives everyone a turn before anyone goes twice', () => {
    const players = ids(16).map((id, i) => ({ id, name: id, team: i % 2 ? 'B' as const : 'A' as const }));
    let s = { team: 'B', giverId: '' } as Settings;
    const givers = Array.from({ length: 16 }, () => { s = nextTurn(s, players); return s.giverId; });
    expect(new Set(givers).size).toBe(16);
  });
});

describe('Two Rooms', () => {
  it('deals even teams and even rooms at every size', () => {
    for (let n = 6; n <= 30; n++) {
      const { roles, rooms } = deal(ids(n));
      const list = Object.values(roles);
      expect(list).toHaveLength(n);
      expect(list.filter((r) => r === 'President')).toHaveLength(1);
      expect(list.filter((r) => r === 'Bomber')).toHaveLength(1);
      expect(list.filter((r) => COLOR[r] === 'blue')).toHaveLength(Math.floor(n / 2));
      expect(list.filter((r) => COLOR[r] === 'red')).toHaveLength(Math.floor(n / 2));
      expect(Math.abs(Object.values(rooms).filter((r) => r === 1).length - n / 2)).toBeLessThanOrEqual(0.5);
      expect(hostages(n, 1)).toBeLessThan(n / 2);
    }
  });
});

describe('Assassin', () => {
  const ring: Ring = { order: ['a', 'b', 'c'], missions: { a: 'ma', b: 'mb', c: 'mc' } };
  it('hands the target and mission of whoever is out to their hunter', () => {
    const { ring: next, hunterId } = takeOut(ring, 'b');
    expect(hunterId).toBe('a');
    expect(targetOf(next, 'a')).toBe('c');
    expect(next.missions).toEqual({ a: 'mb', c: 'mc' });
  });
  it('wraps around, and ends with one person left', () => {
    const first = takeOut(ring, 'a');
    expect(first.hunterId).toBe('c');
    expect(takeOut(first.ring, 'b').ring.order).toEqual(['c']);
  });
});

describe('Herd Mentality', () => {
  it('treats spelling variants as one answer', () => {
    expect(normalize('The Dogs!')).toBe(normalize('dog'));
    expect(normalize('glass')).toBe('glass');
    expect(groupAnswers({ a: 'Dog', b: 'dogs', c: 'Cat' }).map((g) => g.ids.length)).toEqual([2, 1]);
  });
  it('has no herd on a tie or when everyone differs', () => {
    expect(herdOf(groupAnswers({ a: 'x', b: 'x', c: 'y', d: 'y' }))).toEqual([]);
    expect(herdOf(groupAnswers({ a: 'x', b: 'y', c: 'z' }))).toEqual([]);
    expect(herdOf(groupAnswers({ a: 'x', b: 'x', c: 'y' }))).toEqual(['a', 'b']);
  });
  it('gives the pink cow only to a lone odd one out', () => {
    expect(oddOneOut(groupAnswers({ a: 'x', b: 'x', c: 'y' }))).toBe('c');
    expect(oddOneOut(groupAnswers({ a: 'x', b: 'x', c: 'y', d: 'z' }))).toBeNull();
  });
  it('combines two groups', () => {
    const merged = combine(groupAnswers({ a: 'soda', b: 'pop', c: 'tea' }), 0, 1);
    expect(merged[0].ids.sort()).toEqual(['a', 'b']);
    expect(merged).toHaveLength(2);
  });
  it('will not crown the pink cow holder, or a tie', () => {
    expect(winnerOf({ a: 8, b: 3 }, 'a')).toBeNull();
    expect(winnerOf({ a: 8, b: 8 }, undefined)).toBeNull();
    expect(winnerOf({ a: 9, b: 8 }, undefined)).toBe('a');
  });
});

describe('Most Likely To', () => {
  it('ignores votes for people who left, and shares ties', () => {
    const result = tally({ a: 'x', b: 'y', c: 'gone', d: 'gone' }, ['x', 'y']);
    expect(crowned(result).sort()).toEqual(['x', 'y']);
  });
});

describe('Human Bingo', () => {
  it('deals 16 different squares and spots rows, columns and diagonals', () => {
    expect(new Set(newCard()).size).toBe(16);
    const on = (...squares: number[]) => Object.fromEntries(squares.map((i) => [i, 'x']));
    expect(hasLine(on(4, 5, 6, 7))).toBe(true);
    expect(hasLine(on(1, 5, 9, 13))).toBe(true);
    expect(hasLine(on(3, 6, 9, 12))).toBe(true);
    expect(hasLine(on(0, 1, 2, 4))).toBe(false);
  });
});
