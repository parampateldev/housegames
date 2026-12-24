import { describe, expect, it } from 'vitest';
import { wrapped, yourWrapped, type Round } from '../../apps/web/src/games/most-likely/game';

const r = (votes: Record<string, string>, winners: string[], ms: Record<string, number> = {}, text = 'q'): Round => ({ text, votes, winners, ms });
const present = ['a', 'b', 'c', 'd'];
const rounds: Round[] = [
  r({ a: 'b', b: 'b', c: 'b', d: 'a' }, ['b'], { a: 1000, b: 5000, c: 2000, d: 9000 }, 'sing'),
  r({ a: 'b', b: 'a', c: 'b', d: 'd' }, ['b'], { a: 1200, b: 6000, c: 2500, d: 8000 }, 'dance'),
  r({ a: 'b', b: 'a', c: 'a', d: 'c' }, ['a'], { a: 800, b: 7000, c: 3000, d: 7000 }, 'nap'),
];
const award = (title: string) => wrapped(rounds, present).find((a) => a.title === title);

describe('Most Likely To Wrapped', () => {
  it('finds the most crowned and most voted', () => {
    expect(award('Most crowned')).toMatchObject({ who: ['b'], detail: 'won 2 crowns' });
    expect(award('Most pointed at')).toMatchObject({ who: ['b'], detail: '6 votes in all' });
  });
  it('times votes, fastest and slowest', () => {
    expect(award('Quickest finger')).toMatchObject({ who: ['a'], detail: 'voted in 1.0s on average' });
    expect(award('Took their sweet time')).toMatchObject({ who: ['d'] });
    expect(award('Fastest single vote')).toMatchObject({ who: ['a'], detail: '0.8s on "nap"' });
  });
  it('spots self votes, fans and mutual fans', () => {
    expect(award('Their own biggest fan')?.who.sort()).toEqual(['b', 'd']);
    expect(award('Biggest fan')).toMatchObject({ who: ['a', 'b'] });
    expect(award('Mutual fan club')).toMatchObject({ who: ['a', 'b'], detail: 'picked each other 2 times each' });
  });
  it('ignores bad clocks and people who left', () => {
    const odd = wrapped([r({ a: 'b', z: 'b' }, ['b'], { a: -5, z: 1 })], ['a', 'b']);
    expect(odd.find((a) => a.title === 'Fastest single vote')).toBeUndefined();
    expect(odd.find((a) => a.title === 'Most pointed at')?.who).toEqual(['b']);
  });
  it('is empty-safe', () => {
    expect(wrapped([], present)).toEqual([]);
    expect(yourWrapped([], 'a')).toEqual({ crowns: 0, votesFor: 0, selfVotes: 0 });
  });
  it('gives each player their own numbers', () => {
    expect(yourWrapped(rounds, 'b')).toMatchObject({ crowns: 2, votesFor: 6, selfVotes: 1, best: { text: 'sing', votes: 3 }, fan: { id: 'a', times: 3 } });
    expect(yourWrapped(rounds, 'a').favorite).toEqual({ id: 'b', times: 3 });
  });
});
